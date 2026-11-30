"""
Shared pytest fixtures for the University Exam Portal backend test suite.
All fixtures are function-scoped to prevent cross-test state leakage.
"""
from datetime import timedelta
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.utils import timezone
from rest_framework.test import APIClient

from academics.models import (
    AcademicClass,
    ClassEnrollment,
    ClassSubject,
    Department,
    FacultyAssignment,
    Subject,
)
from accounts.models import FacultyProfile, StudentProfile
from announcements.models import Announcement
from common.models import InstitutionSettings
from examinations.models import ExamAssignment, ExamQuestion, ExamStatusHistory, Examination
from examinations.services import build_question_snapshot
from question_bank.models import PracticeQuiz, PracticeQuizQuestion, Question, QuestionOption

User = get_user_model()
TEST_PASSWORD = "TestPass@2026"


@pytest.fixture(autouse=True)
def clear_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def institution(db):
    InstitutionSettings.get_solo()
    dept_cs = Department.objects.create(name="Computer Science", code="CSE", description="CS Dept")
    dept_ec = Department.objects.create(name="Electronics", code="ECE", description="ECE Dept")

    cls_a = AcademicClass.objects.create(
        name="TY-CS-A", department=dept_cs, course="B.Tech", semester=5, academic_year="2026-2027"
    )
    cls_b = AcademicClass.objects.create(
        name="SY-EC-B", department=dept_ec, course="B.Tech", semester=3, academic_year="2026-2027"
    )

    subj_dbms = Subject.objects.create(name="DBMS", code="CS301", department=dept_cs, semester=5, credits=4)
    subj_ml = Subject.objects.create(name="Machine Learning", code="CS302", department=dept_cs, semester=5, credits=4)
    subj_sig = Subject.objects.create(name="Signals", code="EC201", department=dept_ec, semester=3, credits=4)

    ClassSubject.objects.create(academic_class=cls_a, subject=subj_dbms)
    ClassSubject.objects.create(academic_class=cls_a, subject=subj_ml)
    ClassSubject.objects.create(academic_class=cls_b, subject=subj_sig)

    admin_user = User.objects.create_superuser(
        username="admin1",
        email="admin1@example.edu",
        password=TEST_PASSWORD,
        first_name="Kavita",
        last_name="Rao",
    )

    fac1_user = User.objects.create_user(
        username="faculty1",
        email="faculty1@example.edu",
        password=TEST_PASSWORD,
        first_name="Meera",
        last_name="Nair",
        role=User.Role.FACULTY,
    )
    fac1 = FacultyProfile.objects.create(
        user=fac1_user, employee_id="FAC-001", department=dept_cs, designation="Assistant Professor"
    )
    fac2_user = User.objects.create_user(
        username="faculty2",
        email="faculty2@example.edu",
        password=TEST_PASSWORD,
        first_name="Rohan",
        last_name="Desai",
        role=User.Role.FACULTY,
    )
    fac2 = FacultyProfile.objects.create(
        user=fac2_user, employee_id="FAC-002", department=dept_ec, designation="Associate Professor"
    )

    FacultyAssignment.objects.create(
        faculty=fac1, subject=subj_dbms, academic_class=cls_a, academic_year="2026-2027"
    )
    FacultyAssignment.objects.create(
        faculty=fac1, subject=subj_ml, academic_class=cls_a, academic_year="2026-2027"
    )
    FacultyAssignment.objects.create(
        faculty=fac2, subject=subj_sig, academic_class=cls_b, academic_year="2026-2027"
    )

    stu1_user = User.objects.create_user(
        username="student1",
        email="student1@example.edu",
        password=TEST_PASSWORD,
        first_name="Aarav",
        last_name="Sharma",
        role=User.Role.STUDENT,
    )
    stu1 = StudentProfile.objects.create(
        user=stu1_user,
        roll_number="CS-001",
        department=dept_cs,
        course="B.Tech",
        academic_class=cls_a,
        semester=5,
        academic_year="2026-2027",
    )
    ClassEnrollment.objects.create(student=stu1, academic_class=cls_a, academic_year="2026-2027")

    stu2_user = User.objects.create_user(
        username="student2",
        email="student2@example.edu",
        password=TEST_PASSWORD,
        first_name="Diya",
        last_name="Patel",
        role=User.Role.STUDENT,
    )
    stu2 = StudentProfile.objects.create(
        user=stu2_user,
        roll_number="CS-002",
        department=dept_cs,
        course="B.Tech",
        academic_class=cls_a,
        semester=5,
        academic_year="2026-2027",
    )
    ClassEnrollment.objects.create(student=stu2, academic_class=cls_a, academic_year="2026-2027")

    stu3_user = User.objects.create_user(
        username="student3",
        email="student3@example.edu",
        password=TEST_PASSWORD,
        first_name="Kabir",
        last_name="Mehta",
        role=User.Role.STUDENT,
    )
    stu3 = StudentProfile.objects.create(
        user=stu3_user,
        roll_number="EC-001",
        department=dept_ec,
        course="B.Tech",
        academic_class=cls_b,
        semester=3,
        academic_year="2026-2027",
    )
    ClassEnrollment.objects.create(student=stu3, academic_class=cls_b, academic_year="2026-2027")

    # Create questions across all 4 types
    q1 = Question.objects.create(
        owner=fac1,
        subject=subj_dbms,
        topic="Normalization",
        difficulty="EASY",
        question_type="SINGLE_CHOICE",
        question_text="Which normal form removes partial dependency?",
        explanation="2NF removes partial functional dependencies.",
        default_marks=Decimal("2.00"),
    )
    q1_o1 = QuestionOption.objects.create(question=q1, option_text="1NF", option_order=1, is_correct=False)
    q1_o2 = QuestionOption.objects.create(question=q1, option_text="2NF", option_order=2, is_correct=True)

    q2 = Question.objects.create(
        owner=fac1,
        subject=subj_dbms,
        topic="Transactions",
        difficulty="MEDIUM",
        question_type="MULTIPLE_CHOICE",
        question_text="Select ACID properties.",
        explanation="Atomicity and Durability are ACID properties.",
        default_marks=Decimal("4.00"),
    )
    q2_o1 = QuestionOption.objects.create(question=q2, option_text="Atomicity", option_order=1, is_correct=True)
    q2_o2 = QuestionOption.objects.create(question=q2, option_text="Durability", option_order=2, is_correct=True)
    q2_o3 = QuestionOption.objects.create(question=q2, option_text="Latency", option_order=3, is_correct=False)

    q3 = Question.objects.create(
        owner=fac1,
        subject=subj_dbms,
        topic="Indexing",
        difficulty="EASY",
        question_type="TRUE_FALSE",
        question_text="B+ trees keep all data pointers in leaf nodes.",
        explanation="True for B+ trees.",
        default_marks=Decimal("2.00"),
    )
    q3_o1 = QuestionOption.objects.create(question=q3, option_text="True", option_order=1, is_correct=True)
    q3_o2 = QuestionOption.objects.create(question=q3, option_text="False", option_order=2, is_correct=False)

    q4 = Question.objects.create(
        owner=fac1,
        subject=subj_dbms,
        topic="Keys",
        difficulty="EASY",
        question_type="SHORT_ANSWER",
        question_text="Name the key that uniquely identifies each tuple.",
        correct_text="PRIMARY KEY",
        explanation="Primary key uniquely identifies tuples.",
        default_marks=Decimal("2.00"),
    )

    now = timezone.now()
    live_exam = Examination.objects.create(
        title="DBMS Live IA",
        creator=fac1,
        subject=subj_dbms,
        exam_type="INTERNAL",
        duration_minutes=60,
        start_at=now - timedelta(minutes=10),
        end_at=now + timedelta(hours=2),
        status=Examination.Status.LIVE,
        total_marks=Decimal("10.00"),
        negative_marking=False,
        negative_mark_value=Decimal("0.50"),
        answer_review=Examination.AnswerReview.AFTER_PUBLICATION,
        academic_year="2026-2027",
        semester=5,
    )
    ExamAssignment.objects.create(examination=live_exam, academic_class=cls_a, academic_year="2026-2027")
    ExamStatusHistory.objects.create(examination=live_exam, status="LIVE", actor=fac1_user.full_name, note="Live")
    for idx, q in enumerate([q1, q2, q3, q4], start=1):
        snap, akey = build_question_snapshot(q, q.default_marks)
        ExamQuestion.objects.create(
            examination=live_exam,
            original_question=q,
            question_snapshot=snap,
            answer_key=akey,
            marks=q.default_marks,
            question_order=idx,
        )

    draft_exam = Examination.objects.create(
        title="ML Draft Exam",
        creator=fac1,
        subject=subj_ml,
        exam_type="MIDTERM",
        duration_minutes=90,
        start_at=now + timedelta(days=2),
        end_at=now + timedelta(days=2, hours=2),
        status=Examination.Status.DRAFT,
        total_marks=Decimal("2.00"),
        academic_year="2026-2027",
        semester=5,
    )
    ExamAssignment.objects.create(examination=draft_exam, academic_class=cls_a, academic_year="2026-2027")
    snap, akey = build_question_snapshot(q1, q1.default_marks)
    ExamQuestion.objects.create(
        examination=draft_exam,
        original_question=q1,
        question_snapshot=snap,
        answer_key=akey,
        marks=q1.default_marks,
        question_order=1,
    )

    quiz = PracticeQuiz.objects.create(
        creator=fac1,
        title="DBMS Practice Drill",
        topic="Normalization",
        subject=subj_dbms,
        difficulty="EASY",
        status=PracticeQuiz.Status.ACTIVE,
        instant_feedback=True,
        show_explanations=True,
    )
    PracticeQuizQuestion.objects.create(quiz=quiz, question=q1, order=1)
    PracticeQuizQuestion.objects.create(quiz=quiz, question=q4, order=2)

    Announcement.objects.create(
        title="Public Exam Notice",
        summary="Exam guidelines published.",
        body="Read all guidelines carefully.",
        category="EXAMINATION",
        priority="IMPORTANT",
        status=Announcement.Status.PUBLISHED,
        audience=Announcement.Audience.ALL,
        author=admin_user,
        visible_from=now - timedelta(hours=1),
        published_at=now - timedelta(hours=1),
    )

    return {
        "dept_cs": dept_cs,
        "dept_ec": dept_ec,
        "cls_a": cls_a,
        "cls_b": cls_b,
        "subj_dbms": subj_dbms,
        "subj_ml": subj_ml,
        "subj_sig": subj_sig,
        "admin": admin_user,
        "fac1_user": fac1_user,
        "fac1": fac1,
        "fac2_user": fac2_user,
        "fac2": fac2,
        "stu1_user": stu1_user,
        "stu1": stu1,
        "stu2_user": stu2_user,
        "stu2": stu2,
        "stu3_user": stu3_user,
        "stu3": stu3,
        "questions": [q1, q2, q3, q4],
        "q1_correct_id": str(q1_o2.id),
        "q1_wrong_id": str(q1_o1.id),
        "q2_correct_ids": [str(q2_o1.id), str(q2_o2.id)],
        "q2_wrong_id": str(q2_o3.id),
        "q3_correct_id": str(q3_o1.id),
        "live_exam": live_exam,
        "draft_exam": draft_exam,
        "quiz": quiz,
    }


def login_as(client: APIClient, username: str, portal: str, password: str = TEST_PASSWORD):
    resp = client.post(
        "/api/v1/auth/login/",
        {"username_or_email": username, "password": password, "portal": portal},
        format="json",
    )
    assert resp.status_code == 200, resp.content
    return resp
