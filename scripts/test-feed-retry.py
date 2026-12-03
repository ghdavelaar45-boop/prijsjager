import ssl
import unittest
from unittest.mock import Mock
from urllib.error import HTTPError, URLError
from feed_retry import retry_download

class RetryTests(unittest.TestCase):
    def test_temporary_failure_recovers(self):
        for error in (TimeoutError(), URLError('temporary'), HTTPError('https://example.invalid',503,'',{},None)):
            operation = Mock(side_effect=[error,b'ok'])
            sleep = Mock()
            self.assertEqual(retry_download(operation,'test',sleep=sleep),b'ok')
            self.assertEqual(operation.call_count,2)
            sleep.assert_called_once_with(5)
    def test_no_retry_for_invalid_data_authentication_or_tls(self):
        for error in (ValueError('bad data'), HTTPError('https://example.invalid',401,'',{},None), HTTPError('https://example.invalid',403,'',{},None), URLError(ssl.SSLError('bad certificate'))):
            operation = Mock(side_effect=error)
            sleep = Mock()
            with self.assertRaises(type(error)):
                retry_download(operation,'test',sleep=sleep)
            self.assertEqual(operation.call_count,1)
            sleep.assert_not_called()
    def test_persistent_error_not_hidden(self):
        operation = Mock(side_effect=TimeoutError())
        with self.assertRaises(TimeoutError):
            retry_download(operation,'test',sleep=Mock())
        self.assertEqual(operation.call_count,2)
    def test_rate_limit_respects_retry_after(self):
        for seconds in ('15','120'):
            error = HTTPError('https://example.invalid',429,'',{'Retry-After':seconds},None)
            operation = Mock(side_effect=[error,b'ok'])
            sleep = Mock()
            if seconds=='15':
                self.assertEqual(retry_download(operation,'test',sleep=sleep),b'ok')
                sleep.assert_called_once_with(15)
            else:
                with self.assertRaises(HTTPError):
                    retry_download(operation,'test',sleep=sleep)
                sleep.assert_not_called()
if __name__=='__main__':
    unittest.main()
