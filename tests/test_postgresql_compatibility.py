from sqlalchemy import create_mock_engine, select
from sqlalchemy.dialects import postgresql

from backend.app.db.base import Base
from backend.app.db.models import CourseOffering


def test_models_compile_for_postgresql():
    statements: list[str] = []
    engine = create_mock_engine(
        "postgresql+psycopg://user:password@localhost/test",
        lambda sql, *_args, **_kwargs: statements.append(str(sql.compile(dialect=postgresql.dialect()))),
    )
    Base.metadata.create_all(engine)
    assert any("CREATE TABLE course_offerings" in statement for statement in statements)
    assert any("CREATE TABLE grade_records" in statement for statement in statements)


def test_course_search_compiles_to_postgresql_ilike():
    query = select(CourseOffering).where(CourseOffering.course_name.ilike("%微積分%"))
    compiled = str(query.compile(dialect=postgresql.dialect()))
    assert "ILIKE" in compiled
