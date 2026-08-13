from backend.app.providers.grades.base import GradeProvider


class CSVGradeProvider(GradeProvider):
    async def search(self, course_name: str, instructors: list[str]) -> list[dict]: return []
    async def fetch_history(self, course_name: str, instructors: list[str]) -> list[dict]: return []

