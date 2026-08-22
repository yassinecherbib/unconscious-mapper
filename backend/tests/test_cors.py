import unittest

from fastapi.testclient import TestClient

from app.main import create_app, parse_frontend_origins


PRIMARY_ORIGIN = "https://unconscious-mapper.vercel.app"
PROJECTS_ORIGIN = "https://unconscious-mapper-yassinecherbibs-projects.vercel.app"


class CorsTests(unittest.TestCase):
    def test_parser_normalizes_trailing_slashes_and_empty_values(self):
        self.assertEqual(
            parse_frontend_origins(f" {PRIMARY_ORIGIN}/, , {PROJECTS_ORIGIN}/// "),
            [PRIMARY_ORIGIN, PROJECTS_ORIGIN],
        )

    def test_both_production_aliases_are_allowed(self):
        client = TestClient(create_app(f"{PRIMARY_ORIGIN}, {PROJECTS_ORIGIN}"))
        try:
            for origin in (PRIMARY_ORIGIN, PROJECTS_ORIGIN):
                response = client.options(
                    "/health",
                    headers={
                        "Origin": origin,
                        "Access-Control-Request-Method": "GET",
                        "Access-Control-Request-Headers": "authorization,content-type",
                    },
                )
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.headers["access-control-allow-origin"], origin)
        finally:
            client.close()

    def test_unapproved_origin_is_rejected(self):
        client = TestClient(create_app(f"{PRIMARY_ORIGIN}, {PROJECTS_ORIGIN}"))
        try:
            response = client.options(
                "/health",
                headers={
                    "Origin": "https://attacker.example",
                    "Access-Control-Request-Method": "GET",
                    "Access-Control-Request-Headers": "authorization,content-type",
                },
            )
            self.assertEqual(response.status_code, 400)
            self.assertIn("Disallowed CORS origin", response.text)
        finally:
            client.close()


if __name__ == "__main__":
    unittest.main()
