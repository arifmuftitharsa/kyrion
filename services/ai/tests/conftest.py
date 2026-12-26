import io
import logging

import pytest

from kyrion_indexer.log import NAMA_LOGGER, buat_logger


@pytest.fixture
def log():
    """(aliran, logger): log terstruktur yang bisa dibaca kembali oleh uji."""
    aliran = io.StringIO()
    logger = buat_logger(aliran)
    yield aliran, logger
    logging.getLogger(NAMA_LOGGER).handlers.clear()
