import starlette.testclient as starlette_testclient


def test_starlette_testclient_uses_httpx2() -> None:
    assert starlette_testclient.httpx.__name__ == "httpx2"
