from abc import ABC, abstractmethod


class ArticleSearchProvider(ABC):
    @abstractmethod
    async def search(self, course_name: str, instructors: list[str], source_school: str) -> list[dict]: ...

