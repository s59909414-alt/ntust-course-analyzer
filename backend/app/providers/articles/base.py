from abc import ABC, abstractmethod


class ArticleSearchProvider(ABC):
    @abstractmethod
    async def search(self, course_name: str, source_school: str) -> list[dict]: ...
