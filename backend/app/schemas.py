from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator


PositiveMoney = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]
NonNegativeMoney = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]
PositiveQuantity = Annotated[int, Field(gt=0)]
T = TypeVar("T")


class PageResult(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class RegisterInput(BaseModel):
    full_name: Annotated[str, Field(min_length=2, max_length=120)]
    email: EmailStr
    password: Annotated[str, Field(min_length=10, max_length=128)]


class UserRead(ORMModel):
    id: int
    full_name: str
    email: str
    role: str
    is_active: bool
    created_at: datetime


class UserRoleUpdate(BaseModel):
    role: Literal["admin", "staff"]
    is_active: bool = True


class SupplierInput(BaseModel):
    name: Annotated[str, Field(min_length=2, max_length=160)]
    contact_person: Annotated[str | None, Field(max_length=120)] = None
    phone: Annotated[str, Field(min_length=3, max_length=40)]
    email: EmailStr | None = None
    address: Annotated[str | None, Field(max_length=2000)] = None


class SupplierRead(ORMModel):
    id: int
    name: str
    contact_person: str | None
    phone: str
    email: str | None
    address: str | None
    created_at: datetime


class CustomerInput(BaseModel):
    name: Annotated[str, Field(min_length=2, max_length=160)]
    phone: Annotated[str | None, Field(max_length=40)] = None
    email: EmailStr | None = None
    address: Annotated[str | None, Field(max_length=2000)] = None


class CustomerRead(ORMModel):
    id: int
    name: str
    phone: str | None
    email: str | None
    address: str | None
    created_at: datetime


class MedicineInput(BaseModel):
    name: Annotated[str, Field(min_length=2, max_length=180)]
    category: Annotated[str, Field(min_length=2, max_length=100)]
    manufacturer: Annotated[str, Field(min_length=2, max_length=160)]
    batch_number: Annotated[str, Field(min_length=1, max_length=80)]
    barcode: Annotated[str | None, Field(max_length=100)] = None
    supplier_id: int | None = None
    purchase_price: NonNegativeMoney
    selling_price: PositiveMoney
    quantity: Annotated[int, Field(ge=0, le=2_000_000)]
    reorder_level: Annotated[int, Field(ge=0, le=2_000_000)] = 10
    expiry_date: date


class MedicineRead(ORMModel):
    id: int
    name: str
    category: str
    manufacturer: str
    batch_number: str
    barcode: str | None
    supplier_id: int | None
    purchase_price: Decimal
    selling_price: Decimal
    quantity: int
    reorder_level: int
    expiry_date: date
    created_at: datetime

    @property
    def stock_status(self) -> str:
        if self.expiry_date < date.today():
            return "expired"
        if self.quantity <= self.reorder_level:
            return "low"
        return "healthy"


class PurchaseLineInput(BaseModel):
    medicine_id: int
    quantity: PositiveQuantity
    unit_price: NonNegativeMoney


class PurchaseCreate(BaseModel):
    supplier_id: int
    notes: Annotated[str | None, Field(max_length=2000)] = None
    items: Annotated[list[PurchaseLineInput], Field(min_length=1, max_length=100)]

    @model_validator(mode="after")
    def unique_medicines(self):
        ids = [item.medicine_id for item in self.items]
        if len(ids) != len(set(ids)):
            raise ValueError("A medicine can only appear once per purchase")
        return self


class PurchaseLineRead(ORMModel):
    id: int
    medicine_id: int
    medicine_name: str
    quantity: int
    unit_price: Decimal
    line_total: Decimal


class PurchaseRead(ORMModel):
    id: int
    invoice_number: str
    supplier_id: int
    user_id: int
    purchased_at: datetime
    subtotal: Decimal
    notes: str | None
    items: list[PurchaseLineRead]


class SaleLineInput(BaseModel):
    medicine_id: int
    quantity: PositiveQuantity


class SaleCreate(BaseModel):
    customer_id: int | None = None
    discount: NonNegativeMoney = Decimal("0")
    tax_rate: Annotated[Decimal, Field(ge=0, le=100, max_digits=5, decimal_places=2)] = Decimal("0")
    payment_method: Literal["cash", "card", "transfer", "other"] = "cash"
    notes: Annotated[str | None, Field(max_length=2000)] = None
    items: Annotated[list[SaleLineInput], Field(min_length=1, max_length=100)]

    @model_validator(mode="after")
    def unique_medicines(self):
        ids = [item.medicine_id for item in self.items]
        if len(ids) != len(set(ids)):
            raise ValueError("A medicine can only appear once per sale")
        return self


class SaleLineRead(ORMModel):
    id: int
    medicine_id: int
    medicine_name: str
    quantity: int
    unit_price: Decimal
    line_total: Decimal


class SaleRead(ORMModel):
    id: int
    invoice_number: str
    customer_id: int | None
    user_id: int
    sold_at: datetime
    subtotal: Decimal
    discount: Decimal
    tax_rate: Decimal
    tax_amount: Decimal
    total: Decimal
    payment_method: str
    notes: str | None
    items: list[SaleLineRead]
