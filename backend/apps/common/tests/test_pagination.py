"""
Tests for standard pagination configuration.
"""
from django.test import TestCase
from rest_framework.request import Request
from rest_framework.test import APIRequestFactory

from common.pagination import StandardResultsPagination


class PaginationTestCase(TestCase):
    """Verify pagination returns correct envelope format."""

    def setUp(self):
        self.factory = APIRequestFactory()
        self.paginator = StandardResultsPagination()

    def _drf_request(self, path):
        return Request(self.factory.get(path))

    def test_pagination_config(self):
        """Verify pagination configuration values."""
        self.assertEqual(self.paginator.page_size, 20)
        self.assertEqual(self.paginator.page_size_query_param, "page_size")
        self.assertEqual(self.paginator.max_page_size, 200)

    def test_pagination_envelope_structure(self):
        """Verify paginated response has correct envelope structure."""
        # Create test data
        test_data = list(range(50))
        
        # Create a request
        request = self._drf_request("/test/")
        
        # Paginate the queryset
        paginated = self.paginator.paginate_queryset(test_data, request)
        
        # Get the response data
        response_data = self.paginator.get_paginated_response(paginated).data
        
        # Verify envelope structure
        self.assertIn("count", response_data)
        self.assertIn("next", response_data)
        self.assertIn("previous", response_data)
        self.assertIn("results", response_data)
        
        # Verify counts
        self.assertEqual(response_data["count"], 50)
        self.assertEqual(len(response_data["results"]), 20)

    def test_custom_page_size(self):
        """Verify custom page_size query parameter works."""
        test_data = list(range(100))
        
        # Request with custom page size
        request = self._drf_request("/test/?page_size=50")
        
        paginated = self.paginator.paginate_queryset(test_data, request)
        response_data = self.paginator.get_paginated_response(paginated).data
        
        self.assertEqual(len(response_data["results"]), 50)

    def test_max_page_size_limit(self):
        """Verify max_page_size limit is enforced."""
        test_data = list(range(300))
        
        # Request with page size exceeding max
        request = self._drf_request("/test/?page_size=250")
        
        paginated = self.paginator.paginate_queryset(test_data, request)
        response_data = self.paginator.get_paginated_response(paginated).data
        
        # Should be limited to max_page_size (200)
        self.assertEqual(len(response_data["results"]), 200)

    def test_next_previous_links(self):
        """Verify next and previous links are populated correctly."""
        test_data = list(range(50))
        
        # First page - should have next, no previous
        request = self._drf_request("/test/?page=1")
        paginated = self.paginator.paginate_queryset(test_data, request)
        response_data = self.paginator.get_paginated_response(paginated).data
        
        self.assertIsNotNone(response_data["next"])
        self.assertIsNone(response_data["previous"])
        
        # Second page - should have both next and previous
        request = self._drf_request("/test/?page=2")
        paginated = self.paginator.paginate_queryset(test_data, request)
        response_data = self.paginator.get_paginated_response(paginated).data
        
        self.assertIsNotNone(response_data["next"])
        self.assertIsNotNone(response_data["previous"])
        
        # Last page - should have previous, no next
        request = self._drf_request("/test/?page=3")
        paginated = self.paginator.paginate_queryset(test_data, request)
        response_data = self.paginator.get_paginated_response(paginated).data
        
        self.assertIsNone(response_data["next"])
        self.assertIsNotNone(response_data["previous"])
