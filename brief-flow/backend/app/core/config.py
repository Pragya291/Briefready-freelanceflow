from dataclasses import dataclass
@dataclass(frozen=True)
class BackendPolicy:
    max_page_size:int=100
    max_import_tasks:int=100
    max_request_chars:int=12000
    max_brief_bytes:int=200000
POLICY=BackendPolicy()
