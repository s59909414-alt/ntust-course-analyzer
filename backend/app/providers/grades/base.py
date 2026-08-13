from abc import ABC, abstractmethod


class GradeProvider(ABC):
    @abstractmethod
    async def search(self, course_name: str, instructors: list[str]) -> list[dict]: ...

    @abstractmethod
    async def fetch_history(self, course_name: str, instructors: list[str]) -> list[dict]: ...

