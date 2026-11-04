import os
import pytest

# Ensure a testing key is set for unit test execution
os.environ.setdefault("ML_API_KEY", "test-finsight-ml-key-12345")
os.environ.setdefault("ENVIRONMENT", "testing")
