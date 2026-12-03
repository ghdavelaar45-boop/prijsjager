"""Bounded retry for transient, read-only feed downloads; never retry invalid data."""
import http.client
import sys
import time
from urllib.error import HTTPError, URLError

TRANSIENT_HTTP = {408, 429, 500, 502, 503, 504}

def retry_download(operation, network, *, sleep=time.sleep):
    try:
        return operation()
    except HTTPError as exc:
        if exc.code not in TRANSIENT_HTTP:
            raise
        delay = 5
        if exc.code == 429:
            retry_after = exc.headers.get('Retry-After') if exc.headers else None
            if retry_after:
                # Do not retry early when the provider requests a longer delay.
                if not retry_after.isdigit() or int(retry_after) > 30:
                    raise
                delay = max(delay, int(retry_after))
    except URLError as exc:
        # Never retry TLS/certificate verification failures.
        import ssl
        if isinstance(exc.reason, ssl.SSLError):
            raise
        delay = 5
    except (TimeoutError, ConnectionError, http.client.IncompleteRead):
        delay = 5
    print(network + ' temporary feed download problem; retrying once.', file=sys.stderr)
    sleep(delay)
    return operation()
