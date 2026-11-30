"""
Serializers for Examinations (Faculty & Admin views).
"""
from decimal import Decimal

from django.db import transaction
from rest_framework import exceptions, serializers

from academics.models import AcademicClass, FacultyAssignment, Subject
from common.serializers import UTCDateTimeField, UTCModelSerializer, to_ref
from examinations.models import ExamAssignment, ExamQuestion, ExamStatusHistory, Examination
from examinations.services import build_question_snapshot
from question_bank.models import Question
from question_bank.serializers import FacultyQuestionSerializer


class ExamSettingsSerializer(serializers.Serializer):
    shuffle_questions = serializers.BooleanField(default=False)
    shuffle_options = serializers.BooleanField(default=False)
    negative_marking = serializers.BooleanField(default=False)
    negative_mark_value = serializers.DecimalField(max_digits=4, decimal_places=2, default=Decimal("0.00"))
    result_release = serializers.ChoiceField(
        choices=Examination.ResultRelease.choices, default=Examination.ResultRelease.MANUAL
    )
    answer_review = serializers.ChoiceField(
        choices=Examination.AnswerReview.choices, default=Examination.AnswerReview.NONE
    )
    autosave_seconds = serializers.IntegerField(min_value=5, max_value=300, default=30)
    attempt_limit = serializers.IntegerField(min_value=1, max_value=10, default=1)
    late_submission = serializers.BooleanField(default=False)
    pass_percentage = serializers.DecimalField(
        max_digits=5, decimal_places=2, min_value=Decimal("0"), max_value=Decimal("100"), default=Decimal("35")
    )


class ExamQuestionRefInputSerializer(serializers.Serializer):
    question_id = serializers.UUIDField()
    order = serializers.IntegerField(min_value=1)
    marks = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=Decimal("0.01"))


class ExamHistorySerializer(UTCModelSerializer):
    class Meta:
        model = ExamStatusHistory
        fields = ["at", "status", "actor", "note"]


class FacultyExaminationSerializer(UTCModelSerializer):
    subject = serializers.SerializerMethodField()
    subject_id = serializers.PrimaryKeyRelatedField(
        queryset=Subject.objects.all(), source="subject", write_only=True
    )
    department = serializers.SerializerMethodField()
    classes = serializers.SerializerMethodField()
    class_ids = serializers.ListField(
        child=serializers.UUIDField(), write_only=True, required=False
    )
    creator = serializers.SerializerMethodField()
    settings = ExamSettingsSerializer(required=False)
    questions = ExamQuestionRefInputSerializer(many=True, required=False)
    question_count = serializers.SerializerMethodField()
    assigned_count = serializers.SerializerMethodField()
    started_count = serializers.SerializerMethodField()
    submitted_count = serializers.SerializerMethodField()
    pending_evaluation = serializers.SerializerMethodField()
    history = ExamHistorySerializer(many=True, read_only=True)
    start_at = UTCDateTimeField()
    end_at = UTCDateTimeField()

    class Meta:
        model = Examination
        fields = [
            "id",
            "title",
            "description",
            "subject",
            "subject_id",
            "classes",
            "class_ids",
            "creator",
            "department",
            "exam_type",
            "academic_year",
            "semester",
            "start_at",
            "end_at",
            "duration_minutes",
            "total_marks",
            "question_count",
            "status",
            "instructions",
            "settings",
            "questions",
            "assigned_count",
            "started_count",
            "submitted_count",
            "pending_evaluation",
            "history",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "subject",
            "classes",
            "creator",
            "department",
            "total_marks",
            "status",
            "created_at",
            "updated_at",
        ]

    def get_subject(self, obj):
        return to_ref(obj.subject)

    def get_department(self, obj):
        return to_ref(obj.subject.department)

    def get_classes(self, obj):
        return [
            to_ref(a.academic_class, include_code=False)
            for a in obj.assignments.select_related("academic_class").all()
        ]

    def get_creator(self, obj):
        return {"id": str(obj.creator_id), "full_name": obj.creator.user.full_name}

    def get_question_count(self, obj):
        return obj.exam_questions.count()

    def get_assigned_count(self, obj):
        from accounts.models import StudentProfile

        class_ids = list(obj.assignments.values_list("academic_class_id", flat=True))
        if not class_ids:
            return 0
        return StudentProfile.objects.filter(
            academic_class_id__in=class_ids, user__status="ACTIVE"
        ).count()

    def get_started_count(self, obj):
        return obj.attempts.count()

    def get_submitted_count(self, obj):
        return obj.attempts.exclude(status="IN_PROGRESS").count()

    def get_pending_evaluation(self, obj):
        return obj.attempts.filter(status__in=["SUBMITTED", "AUTO_SUBMITTED"]).count()

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["settings"] = {
            "shuffle_questions": instance.shuffle_questions,
            "shuffle_options": instance.shuffle_options,
            "negative_marking": instance.negative_marking,
            "negative_mark_value": float(instance.negative_mark_value),
            "result_release": instance.result_release,
            "answer_review": instance.answer_review,
            "autosave_seconds": instance.autosave_seconds,
            "attempt_limit": instance.attempt_limit,
            "late_submission": instance.late_submission,
            "pass_percentage": float(instance.pass_percentage),
        }
        data["questions"] = [
            {
                "question_id": str(eq.original_question_id or eq.id),
                "order": eq.question_order,
                "marks": float(eq.marks),
            }
            for eq in instance.exam_questions.order_by("question_order")
        ]
        return data

    def validate(self, attrs):
        request = self.context.get("request")
        title = attrs.get("title")
        if title is not None and not title.strip():
            raise serializers.ValidationError({"title": ["Title is required."]})

        start_at = attrs.get("start_at") or (self.instance.start_at if self.instance else None)
        end_at = attrs.get("end_at") or (self.instance.end_at if self.instance else None)
        if start_at and end_at and end_at <= start_at:
            raise serializers.ValidationError({"end_at": ["End must be after start."]})

        subject = attrs.get("subject") or (self.instance.subject if self.instance else None)
        class_ids = attrs.get("class_ids")

        if request and request.user.role == "FACULTY" and subject:
            assigned_subjs = set(
                FacultyAssignment.objects.filter(
                    faculty_id=request.user.id, is_active=True
                ).values_list("subject_id", flat=True)
            )
            if subject.id not in assigned_subjs:
                raise serializers.ValidationError(
                    {"subject_id": ["Select one of your assigned subjects."]}
                )
            if class_ids:
                assigned_classes = set(
                    FacultyAssignment.objects.filter(
                        faculty_id=request.user.id, subject=subject, is_active=True
                    ).values_list("academic_class_id", flat=True)
                )
                if any(cid not in assigned_classes for cid in class_ids):
                    raise serializers.ValidationError(
                        {"class_ids": ["Select only classes assigned to you for this subject."]}
                    )

        questions = attrs.get("questions")
        if questions is not None:
            qids = [q["question_id"] for q in questions]
            found = set(Question.objects.filter(id__in=qids).values_list("id", flat=True))
            if len(found) != len(set(qids)):
                raise serializers.ValidationError({"questions": ["One or more questions do not exist."]})
            orders = [q["order"] for q in questions]
            if len(orders) != len(set(orders)):
                raise serializers.ValidationError({"questions": ["Question orders must be unique."]})
        return attrs

    def _apply_settings(self, exam, settings_data):
        if not settings_data:
            return
        for field in (
            "shuffle_questions",
            "shuffle_options",
            "negative_marking",
            "negative_mark_value",
            "result_release",
            "answer_review",
            "autosave_seconds",
            "attempt_limit",
            "late_submission",
            "pass_percentage",
        ):
            if field in settings_data:
                setattr(exam, field, settings_data[field])

    def _sync_classes(self, exam, class_ids):
        if class_ids is None:
            return
        classes = list(AcademicClass.objects.filter(id__in=class_ids))
        if len(classes) != len(set(class_ids)):
            raise serializers.ValidationError({"class_ids": ["One or more classes do not exist."]})
        ExamAssignment.objects.filter(examination=exam).exclude(academic_class_id__in=class_ids).delete()
        existing = set(
            ExamAssignment.objects.filter(examination=exam).values_list("academic_class_id", flat=True)
        )
        for cls in classes:
            if cls.id not in existing:
                ExamAssignment.objects.create(
                    examination=exam,
                    academic_class=cls,
                    academic_year=exam.academic_year,
                )

    def _sync_questions(self, exam, questions_data):
        if questions_data is None:
            return
        exam.exam_questions.all().delete()
        q_map = {
            q.id: q
            for q in Question.objects.filter(
                id__in=[item["question_id"] for item in questions_data]
            ).prefetch_related("options")
        }
        total = Decimal("0.00")
        for item in sorted(questions_data, key=lambda x: x["order"]):
            q = q_map[item["question_id"]]
            marks = Decimal(item["marks"])
            snapshot, answer_key = build_question_snapshot(q, marks)
            ExamQuestion.objects.create(
                examination=exam,
                original_question=q,
                question_snapshot=snapshot,
                answer_key=answer_key,
                marks=marks,
                question_order=item["order"],
            )
            total += marks
        exam.total_marks = total
        exam.save(update_fields=["total_marks"])

    @transaction.atomic
    def create(self, validated_data):
        settings_data = validated_data.pop("settings", None)
        class_ids = validated_data.pop("class_ids", [])
        questions_data = validated_data.pop("questions", [])
        exam = Examination(**validated_data)
        self._apply_settings(exam, settings_data)
        exam.save()
        self._sync_classes(exam, class_ids)
        self._sync_questions(exam, questions_data)
        ExamStatusHistory.objects.create(
            examination=exam,
            status="CREATED",
            actor=exam.creator.user.full_name,
            note="Examination drafted.",
        )
        return exam

    @transaction.atomic
    def update(self, instance, validated_data):
        settings_data = validated_data.pop("settings", None)
        class_ids = validated_data.pop("class_ids", None)
        questions_data = validated_data.pop("questions", None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        self._apply_settings(instance, settings_data)
        instance.save()
        if class_ids is not None:
            self._sync_classes(instance, class_ids)
        if questions_data is not None:
            self._sync_questions(instance, questions_data)
        request = self.context.get("request")
        actor_name = request.user.full_name if request else instance.creator.user.full_name
        ExamStatusHistory.objects.create(
            examination=instance,
            status="EDITED",
            actor=actor_name,
            note="Configuration updated.",
        )
        return instance


class FacultyExaminationDetailSerializer(FacultyExaminationSerializer):
    question_details = serializers.SerializerMethodField()

    class Meta(FacultyExaminationSerializer.Meta):
        fields = FacultyExaminationSerializer.Meta.fields + ["question_details"]

    def get_question_details(self, obj):
        details = []
        for eq in obj.exam_questions.select_related("original_question__owner__user", "original_question__subject").prefetch_related("original_question__options"):
            if eq.original_question is not None:
                details.append(FacultyQuestionSerializer(eq.original_question).data)
        return details
