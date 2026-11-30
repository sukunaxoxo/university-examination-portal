"""
Serializers for Question Bank and Faculty Practice Quizzes.
"""
from django.db import transaction
from rest_framework import serializers

from academics.models import FacultyAssignment, Subject
from common.serializers import UTCModelSerializer, to_ref
from question_bank.models import PracticeQuiz, PracticeQuizQuestion, Question, QuestionOption


class QuestionOptionSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(required=False)
    option_order = serializers.IntegerField(required=False, min_value=1)

    class Meta:
        model = QuestionOption
        fields = ["id", "option_text", "option_order", "is_correct"]


class FacultyQuestionSerializer(UTCModelSerializer):
    owner = serializers.SerializerMethodField()
    subject = serializers.SerializerMethodField()
    subject_id = serializers.PrimaryKeyRelatedField(
        queryset=Subject.objects.all(),
        source="subject",
        write_only=True,
    )
    options = QuestionOptionSerializer(many=True, required=False)
    usage_count = serializers.SerializerMethodField()
    used_in_locked_exam = serializers.SerializerMethodField()

    class Meta:
        model = Question
        fields = [
            "id",
            "owner",
            "subject",
            "subject_id",
            "topic",
            "difficulty",
            "question_type",
            "question_text",
            "explanation",
            "default_marks",
            "is_active",
            "options",
            "correct_text",
            "usage_count",
            "used_in_locked_exam",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "owner",
            "subject",
            "usage_count",
            "used_in_locked_exam",
            "created_at",
            "updated_at",
        ]

    def get_owner(self, obj):
        return {"id": str(obj.owner_id), "full_name": obj.owner.user.full_name}

    def get_subject(self, obj):
        return to_ref(obj.subject)

    def get_usage_count(self, obj):
        if hasattr(obj, "annotated_usage_count"):
            return obj.annotated_usage_count
        return obj.exam_questions.values("examination_id").distinct().count()

    def get_used_in_locked_exam(self, obj):
        if hasattr(obj, "annotated_used_in_locked_exam"):
            return bool(obj.annotated_used_in_locked_exam)
        return obj.exam_questions.exclude(examination__status="DRAFT").exists()

    def validate(self, attrs):
        qtype = attrs.get("question_type") or (self.instance.question_type if self.instance else None)
        options = attrs.get("options")
        correct_text = attrs.get("correct_text")
        if correct_text is None and self.instance and "correct_text" not in attrs:
            correct_text = self.instance.correct_text

        default_marks = attrs.get("default_marks")
        if default_marks is not None and default_marks <= 0:
            raise serializers.ValidationError({"default_marks": ["Marks must be greater than 0."]})

        if qtype == Question.QuestionType.SHORT_ANSWER:
            if not (correct_text and str(correct_text).strip()):
                raise serializers.ValidationError(
                    {"correct_text": ["Short-answer questions require a non-empty correct_text."]}
                )
        else:
            if options is None and self.instance is not None:
                existing_opts = [
                    {"option_text": o.option_text, "is_correct": o.is_correct}
                    for o in self.instance.options.all()
                ]
                opt_list = existing_opts
            else:
                opt_list = options or []

            if len(opt_list) < 2:
                raise serializers.ValidationError(
                    {"options": ["Provide at least two options for choice/true-false questions."]}
                )
            correct_count = sum(1 for o in opt_list if o.get("is_correct"))
            if qtype in (Question.QuestionType.SINGLE_CHOICE, Question.QuestionType.TRUE_FALSE):
                if correct_count != 1:
                    raise serializers.ValidationError(
                        {"options": [f"{qtype} questions must have exactly one correct option."]}
                    )
            elif qtype == Question.QuestionType.MULTIPLE_CHOICE:
                if correct_count < 1:
                    raise serializers.ValidationError(
                        {"options": ["MULTIPLE_CHOICE questions must have at least one correct option."]}
                    )
        return attrs

    def _sync_options(self, question, options_data):
        question.options.all().delete()
        if question.question_type == Question.QuestionType.SHORT_ANSWER:
            return
        for idx, opt in enumerate(options_data, start=1):
            QuestionOption.objects.create(
                question=question,
                option_text=opt["option_text"],
                option_order=opt.get("option_order") or idx,
                is_correct=bool(opt.get("is_correct", False)),
            )

    @transaction.atomic
    def create(self, validated_data):
        options_data = validated_data.pop("options", [])
        question = Question.objects.create(**validated_data)
        self._sync_options(question, options_data)
        return question

    @transaction.atomic
    def update(self, instance, validated_data):
        options_data = validated_data.pop("options", None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()
        if options_data is not None:
            self._sync_options(instance, options_data)
        elif instance.question_type == Question.QuestionType.SHORT_ANSWER:
            instance.options.all().delete()
        return instance


class FacultyPracticeQuizSerializer(UTCModelSerializer):
    subject = serializers.SerializerMethodField()
    subject_id = serializers.PrimaryKeyRelatedField(
        queryset=Subject.objects.all(),
        source="subject",
        write_only=True,
    )
    owner = serializers.SerializerMethodField()
    question_ids = serializers.ListField(
        child=serializers.UUIDField(),
        write_only=True,
        required=False,
    )
    question_count = serializers.SerializerMethodField()
    estimated_minutes = serializers.SerializerMethodField()

    class Meta:
        model = PracticeQuiz
        fields = [
            "id",
            "title",
            "description",
            "subject",
            "subject_id",
            "topic",
            "difficulty",
            "question_count",
            "estimated_minutes",
            "status",
            "instant_feedback",
            "show_explanations",
            "question_ids",
            "attempt_count",
            "average_score",
            "owner",
            "updated_at",
        ]
        read_only_fields = ["id", "attempt_count", "average_score", "owner", "updated_at"]

    def get_subject(self, obj):
        return to_ref(obj.subject)

    def get_owner(self, obj):
        return {"id": str(obj.creator_id), "full_name": obj.creator.user.full_name}

    def get_question_count(self, obj):
        return obj.quiz_questions.count()

    def get_estimated_minutes(self, obj):
        return max(2, obj.quiz_questions.count() * 2)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["question_ids"] = [
            str(qid)
            for qid in instance.quiz_questions.order_by("order").values_list("question_id", flat=True)
        ]
        return data

    def validate(self, attrs):
        request = self.context.get("request")
        subject = attrs.get("subject") or (self.instance.subject if self.instance else None)
        if request and subject:
            assigned = FacultyAssignment.objects.filter(
                faculty_id=request.user.id,
                subject=subject,
                is_active=True,
            ).exists()
            if not assigned:
                raise serializers.ValidationError(
                    {"subject_id": ["You can only create quizzes for your assigned subjects."]}
                )
        qids = attrs.get("question_ids")
        if self.instance is None and not qids:
            raise serializers.ValidationError({"question_ids": ["Select at least one question."]})
        if qids is not None:
            if len(qids) == 0:
                raise serializers.ValidationError({"question_ids": ["Select at least one question."]})
            found = set(Question.objects.filter(id__in=qids).values_list("id", flat=True))
            if len(found) != len(set(qids)):
                raise serializers.ValidationError({"question_ids": ["One or more questions do not exist."]})
        return attrs

    def _sync_questions(self, quiz, qids):
        if qids is None:
            return
        quiz.quiz_questions.all().delete()
        questions_by_id = {q.id: q for q in Question.objects.filter(id__in=qids)}
        for idx, qid in enumerate(qids, start=1):
            PracticeQuizQuestion.objects.create(quiz=quiz, question=questions_by_id[qid], order=idx)

    @transaction.atomic
    def create(self, validated_data):
        qids = validated_data.pop("question_ids", [])
        quiz = PracticeQuiz.objects.create(**validated_data)
        self._sync_questions(quiz, qids)
        return quiz

    @transaction.atomic
    def update(self, instance, validated_data):
        qids = validated_data.pop("question_ids", None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()
        if qids is not None:
            self._sync_questions(instance, qids)
        return instance
