from html.parser import HTMLParser

import pytest


class PageAssets(HTMLParser):
    """Собрать адреса файлов, которые действительно подключены страницей."""

    def __init__(self):
        super().__init__()
        self.paths = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "script" and attributes.get("src"):
            self.paths.append(attributes["src"])
        if tag == "link" and attributes.get("rel") == "stylesheet":
            self.paths.append(attributes["href"])


def test_frontend_page_and_assets(api_client, api_session, classifier_module):
    """Страница и её CSS/JS доступны без запросов к БД и предсказаний."""
    response = api_client.get("/")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert response.headers["cache-control"] == "no-cache"

    assets = PageAssets()
    assets.feed(response.text)
    assert assets.paths
    for path in assets.paths:
        assert path.startswith("/static/")
        asset = api_client.get(path)
        assert asset.status_code == 200
        assert "text/html" not in asset.headers["content-type"]

    api_session.scalars.assert_not_called()
    classifier_module.classifier.assert_not_called()


@pytest.mark.parametrize(
    "filename", [".env", "pyproject.toml", "src/finsight/api/main.py"]
)
def test_static_files_cannot_escape_frontend(api_client, filename):
    """Через статику нельзя читать приватные файлы из корня проекта."""
    response = api_client.get(f"/static/%2e%2e/{filename}")
    assert response.status_code == 404


def test_frontend_not_in_api_schema(api_client):
    """HTML-страница не подменяет API и не засоряет Swagger."""
    paths = api_client.get("/openapi.json").json()["paths"]
    assert "/" not in paths
    assert "/documents" in paths
    assert "/documents/{document_id}" in paths
