"""
Idempotent development-only demo data seeder.
Refuses to run when DEBUG=False.
"""
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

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

DEMO_PASSWORD = "Demo@2026"


class Command(BaseCommand):
    help = "Seed fictional demo data for local development (requires DEBUG=True). Idempotent."

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("Refusing to seed demo data when DEBUG=False.")

        InstitutionSettings.get_solo()

        cs_dept, _ = Department.objects.get_or_create(
            code="CSE",
            defaults={"name": "Computer Science & Engineering", "description": "Department of CSE"},
        )
        ec_dept, _ = Department.objects.get_or_create(
            code="ECE",
            defaults={"name": "Electronics & Communication", "description": "Department of ECE"},
        )

        cls_ty, _ = AcademicClass.objects.get_or_create(
            name="TY-AIA-9",
            academic_year="2026-2027",
            defaults={"department": cs_dept, "course": "B.Tech", "semester": 5},
        )
        cls_sy, _ = AcademicClass.objects.get_or_create(
            name="SY-ECE-2",
            academic_year="2026-2027",
            defaults={"department": ec_dept, "course": "B.Tech", "semester": 3},
        )

        subj_dbms, _ = Subject.objects.get_or_create(
            code="CS301",
            defaults={"name": "Database Management Systems", "department": cs_dept, "credits": 4, "semester": 5},
        )
        subj_ml, _ = Subject.objects.get_or_create(
            code="CS302",
            defaults={"name": "Machine Learning", "department": cs_dept, "credits": 4, "semester": 5},
        )
        subj_sig, _ = Subject.objects.get_or_create(
            code="EC201",
            defaults={"name": "Signals & Systems", "department": ec_dept, "credits": 4, "semester": 3},
        )

        ClassSubject.objects.get_or_create(academic_class=cls_ty, subject=subj_dbms)
        ClassSubject.objects.get_or_create(academic_class=cls_ty, subject=subj_ml)
        ClassSubject.objects.get_or_create(academic_class=cls_sy, subject=subj_sig)

        # Admin (demo-only)
        admin_user, created = User.objects.get_or_create(
            username="admin.demo",
            defaults={
                "email": "admin.demo@university.test",
                "first_name": "Kavita",
                "last_name": "Rao",
                "role": User.Role.ADMIN,
                "status": User.Status.ACTIVE,
                "is_staff": True,
                "is_superuser": True,
            },
        )
        if created:
            admin_user.set_password(DEMO_PASSWORD)
            admin_user.save()

        # 2 Faculty accounts
        faculty_specs = [
            ("faculty.demo", "faculty.demo@university.test", "Meera", "Nair", "FAC-1024", cs_dept, "Assistant Professor"),
            ("faculty2.demo", "faculty2.demo@university.test", "Rohan", "Desai", "FAC-1088", ec_dept, "Associate Professor"),
        ]
        faculty_profiles = []
        for uname, email, fn, ln, emp_id, dept, desig in faculty_specs:
            u, cr = User.objects.get_or_create(
                username=uname,
                defaults={
                    "email": email,
                    "first_name": fn,
                    "last_name": ln,
                    "role": User.Role.FACULTY,
                    "status": User.Status.ACTIVE,
                },
            )
            if cr:
                u.set_password(DEMO_PASSWORD)
                u.save()
            fp, _ = FacultyProfile.objects.get_or_create(
                user=u,
                defaults={"employee_id": emp_id, "department": dept, "designation": desig},
            )
            faculty_profiles.append(fp)

        FacultyAssignment.objects.get_or_create(
            faculty=faculty_profiles[0], subject=subj_dbms, academic_class=cls_ty, academic_year="2026-2027"
        )
        FacultyAssignment.objects.get_or_create(
            faculty=faculty_profiles[0], subject=subj_ml, academic_class=cls_ty, academic_year="2026-2027"
        )
        FacultyAssignment.objects.get_or_create(
            faculty=faculty_profiles[1], subject=subj_sig, academic_class=cls_sy, academic_year="2026-2027"
        )

        # 3 Student accounts
        student_specs = [
            ("student.demo", "student.demo@university.test", "Aarav", "Sharma", "CS2026-014", cs_dept, cls_ty, 5),
            ("student2.demo", "student2.demo@university.test", "Diya", "Patel", "CS2026-021", cs_dept, cls_ty, 5),
            ("student3.demo", "student3.demo@university.test", "Kabir", "Mehta", "EC2026-009", ec_dept, cls_sy, 3),
        ]
        for uname, email, fn, ln, roll, dept, cls, sem in student_specs:
            u, cr = User.objects.get_or_create(
                username=uname,
                defaults={
                    "email": email,
                    "first_name": fn,
                    "last_name": ln,
                    "role": User.Role.STUDENT,
                    "status": User.Status.ACTIVE,
                },
            )
            if cr:
                u.set_password(DEMO_PASSWORD)
                u.save()
            sp, _ = StudentProfile.objects.get_or_create(
                user=u,
                defaults={
                    "roll_number": roll,
                    "department": dept,
                    "course": "B.Tech",
                    "academic_class": cls,
                    "semester": sem,
                    "academic_year": "2026-2027",
                },
            )
            ClassEnrollment.objects.get_or_create(
                student=sp, academic_class=cls, academic_year="2026-2027"
            )

        # 10 Questions
        q_specs = [
            (subj_dbms, "Normalization", "EASY", "SINGLE_CHOICE", "Which normal form removes partial dependency?", [("First Normal Form", False), ("Second Normal Form", True), ("Third Normal Form", False), ("BCNF", False)], None),
            (subj_dbms, "Transactions", "MEDIUM", "MULTIPLE_CHOICE", "Which properties belong to ACID?", [("Atomicity", True), ("Consistency", True), ("Availability", False), ("Durability", True)], None),
            (subj_dbms, "Indexing", "EASY", "TRUE_FALSE", "A B+ Tree stores all data pointers at leaf nodes.", [("True", True), ("False", False)], None),
            (subj_dbms, "SQL", "MEDIUM", "SINGLE_CHOICE", "Which SQL clause filters grouped rows?", [("WHERE", False), ("HAVING", True), ("ORDER BY", False), ("DISTINCT", False)], None),
            (subj_dbms, "Keys", "EASY", "SHORT_ANSWER", "What acronym stands for a key uniquely identifying every row?", [], "PRIMARY KEY"),
            (subj_ml, "Regression", "EASY", "SINGLE_CHOICE", "Which loss function is standard for ordinary least squares?", [("MSE", True), ("Cross-Entropy", False), ("Hinge", False), ("Cosine", False)], None),
            (subj_ml, "Classification", "MEDIUM", "TRUE_FALSE", "Logistic regression outputs probabilities between 0 and 1.", [("True", True), ("False", False)], None),
            (subj_ml, "Validation", "MEDIUM", "MULTIPLE_CHOICE", "Which techniques reduce overfitting?", [("Regularization", True), ("Cross-validation", True), ("Adding noise labels", False)], None),
            (subj_ml, "Clustering", "HARD", "SINGLE_CHOICE", "K-Means minimizes which objective?", [("Within-cluster sum of squares", True), ("KL divergence", False), ("Gini impurity", False)], None),
            (subj_ml, "Metrics", "EASY", "SHORT_ANSWER", "What metric is the harmonic mean of precision and recall?", [], "F1"),
        ]
        created_questions = []
        for subj, topic, diff, qtype, text, opts, ctext in q_specs:
            q, q_created = Question.objects.get_or_create(
                owner=faculty_profiles[0],
                subject=subj,
                question_text=text,
                defaults={
                    "topic": topic,
                    "difficulty": diff,
                    "question_type": qtype,
                    "correct_text": ctext,
                    "default_marks": Decimal("2.00"),
                    "explanation": f"Concept from {topic}.",
                },
            )
            if q_created and opts:
                for idx, (otext, is_corr) in enumerate(opts, start=1):
                    QuestionOption.objects.create(
                        question=q, option_text=otext, option_order=idx, is_correct=is_corr
                    )
            created_questions.append(q)

        # 2 Examinations (1 LIVE, 1 SCHEDULED)
        now = timezone.now()
        exam_specs = [
            (
                "Database Management Systems — Internal Assessment 2",
                subj_dbms,
                Examination.ExamType.INTERNAL,
                Examination.Status.LIVE,
                now - timedelta(minutes=15),
                now + timedelta(hours=2),
                60,
                created_questions[:5],
            ),
            (
                "Machine Learning — Midterm Evaluation",
                subj_ml,
                Examination.ExamType.MIDTERM,
                Examination.Status.SCHEDULED,
                now + timedelta(days=3),
                now + timedelta(days=3, hours=2),
                90,
                created_questions[5:10],
            ),
        ]
        for title, subj, etype, st, start_at, end_at, dur, qs in exam_specs:
            exam, e_created = Examination.objects.get_or_create(
                title=title,
                creator=faculty_profiles[0],
                defaults={
                    "subject": subj,
                    "exam_type": etype,
                    "duration_minutes": dur,
                    "start_at": start_at,
                    "end_at": end_at,
                    "status": st,
                    "total_marks": Decimal("10.00"),
                    "academic_year": "2026-2027",
                    "semester": 5,
                    "instructions": "Answer all questions carefully before the timer expires.",
                },
            )
            if e_created:
                ExamAssignment.objects.create(
                    examination=exam, academic_class=cls_ty, academic_year="2026-2027"
                )
                for idx, q in enumerate(qs, start=1):
                    snap, akey = build_question_snapshot(q, Decimal("2.00"))
                    ExamQuestion.objects.create(
                        examination=exam,
                        original_question=q,
                        question_snapshot=snap,
                        answer_key=akey,
                        marks=Decimal("2.00"),
                        question_order=idx,
                    )
                ExamStatusHistory.objects.create(
                    examination=exam,
                    status=st,
                    actor=faculty_profiles[0].user.full_name,
                    note="Seeded for demo.",
                )

        # Practice quiz
        quiz, qz_created = PracticeQuiz.objects.get_or_create(
            title="DBMS Normalization Quick Drill",
            creator=faculty_profiles[0],
            defaults={
                "subject": subj_dbms,
                "topic": "Normalization",
                "difficulty": "EASY",
                "status": PracticeQuiz.Status.ACTIVE,
            },
        )
        if qz_created:
            for idx, q in enumerate(created_questions[:3], start=1):
                PracticeQuizQuestion.objects.create(quiz=quiz, question=q, order=idx)

        # Announcements
        Announcement.objects.get_or_create(
            title="Odd Semester Examination Guidelines 2026-27",
            defaults={
                "summary": "Official instructions regarding hall tickets, reporting time, and online portal checks.",
                "body": "Students must sign in 15 minutes prior to the scheduled start time.",
                "category": Announcement.Category.EXAMINATION,
                "priority": Announcement.Priority.IMPORTANT,
                "status": Announcement.Status.PUBLISHED,
                "audience": Announcement.Audience.ALL,
                "author": admin_user,
                "visible_from": now - timedelta(days=1),
                "published_at": now - timedelta(days=1),
            },
        )
        self.stdout.write(self.style.SUCCESS("Demo data seeded successfully (idempotent)."))
