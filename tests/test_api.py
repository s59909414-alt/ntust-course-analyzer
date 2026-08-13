from backend.app.db.models import CourseIdentity, CourseOffering, GradeRecord, Instructor, Semester


def seed(db):
    semester = Semester(code="1151", display_name="115-1", source_file="test.xlsx")
    instructor = Instructor(name="王小明", normalized_name="王小明")
    identity = CourseIdentity(source_school="NTUST", course_name="微積分(一)", normalized_course_name="微積分(一)", teacher_key="王小明")
    db.add_all([semester, instructor, identity]); db.flush()
    db.add(CourseOffering(
        semester_id=semester.id, identity_id=identity.id, source_school="NTUST", source_school_reason="default_ntust",
        course_code="MA1001", course_name="微積分(一)", normalized_course_name="微積分(一)", teacher_string="王小明",
        credits=3, required_elective="必", dimension=None, classroom="TR-101", schedule="M1、M2", notes="", student_count=50,
        capacity=60, raw_data={}, instructors=[instructor],
    ))
    db.add_all([
        GradeRecord(semester="1141", source_school="NTUST", course_name="微積分(一)", normalized_course_name="微積分(一)", instructors="王小明", teacher_key="王小明", gpa=4.0, student_count=80, source="csv", source_reference="a", raw_data={}),
        GradeRecord(semester="1141", source_school="NTUST", course_name="微積分(一)", normalized_course_name="微積分(一)", instructors="李小華", teacher_key="李小華", gpa=3.6, student_count=70, source="csv", source_reference="b", raw_data={}),
    ])
    db.commit()


def test_health(client):
    assert client.get("/api/health").status_code == 200


def test_course_list_search_and_detail(client, db):
    seed(db)
    response = client.get("/api/courses", params={"semester": "1151", "search": "微積分"})
    assert response.status_code == 200 and response.json()["total"] == 1
    course_id = response.json()["items"][0]["id"]
    detail = client.get(f"/api/courses/{course_id}")
    assert detail.status_code == 200
    assert detail.json()["source_school"] == "NTUST"
    assert detail.json()["analysis"]["weighted_avg_gpa"] == 4.0
    assert client.get(f"/api/courses/{course_id}/history").json()[0]["semester"] == "114-1"
    assert len(client.get(f"/api/courses/{course_id}/comparison").json()) == 2
