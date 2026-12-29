class DomainError(Exception): pass
class AccessDenied(DomainError): pass
class NotFound(DomainError): pass
class ValidationFailed(DomainError): pass
class Conflict(DomainError): pass
