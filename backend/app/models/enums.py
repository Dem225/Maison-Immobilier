from enum import Enum


class UserRole(str, Enum):
    BUYER = "buyer"
    SELLER = "seller"
    SUPER_ADMIN = "super_admin"


class TransactionType(str, Enum):
    SALE = "sale"
    RENT = "rent"


class PropertyType(str, Enum):
    VILLA = "villa"
    APARTMENT = "apartment"
    HOUSE = "house"
    LAND = "land"
    STUDIO = "studio"
    COMMERCIAL = "commercial"


class PropertyStatus(str, Enum):
    DRAFT = "draft"
    PUBLISHED = "published"
    SOLD = "sold"
    RENTED = "rented"
    ARCHIVED = "archived"


class EvaluationStatus(str, Enum):
    PENDING = "pending"
    COMPLETED = "completed"
    REJECTED = "rejected"
