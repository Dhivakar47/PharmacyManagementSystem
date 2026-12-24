from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Customer, Medicine, Sale, SaleItem, Supplier, User
from app.schemas import CustomerInput, CustomerRead, MedicineInput, MedicineRead, SupplierInput, SupplierRead
from app.security import get_current_user


router = APIRouter(prefix="/api", tags=["pharmacy records"])


def _page(query, model, db: Session, page: int, page_size: int):
    count = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.scalars(query.order_by(model.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": rows, "total": count, "page": page, "page_size": page_size}


def _save(db: Session, item):
    db.add(item)
    try:
        db.commit()
        db.refresh(item)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="A unique value is already in use or this record is referenced by a transaction") from exc
    return item


def _validate_supplier(db: Session, supplier_id: int | None):
    if supplier_id is not None and db.get(Supplier, supplier_id) is None:
        raise HTTPException(status_code=404, detail="Supplier not found")


@router.get("/medicines")
def list_medicines(
    q: str = "",
    category: str | None = None,
    stock_status: str | None = Query(default=None, pattern="^(low|healthy|expired)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    query = select(Medicine)
    if q.strip():
        term = f"%{q.strip()}%"
        query = query.where(or_(Medicine.name.ilike(term), Medicine.category.ilike(term), Medicine.manufacturer.ilike(term), Medicine.batch_number.ilike(term), Medicine.barcode.ilike(term)))
    if category:
        query = query.where(Medicine.category == category)
    if stock_status == "expired":
        query = query.where(Medicine.expiry_date < date.today())
    elif stock_status == "low":
        query = query.where(Medicine.expiry_date >= date.today(), Medicine.quantity <= Medicine.reorder_level)
    elif stock_status == "healthy":
        query = query.where(Medicine.expiry_date >= date.today(), Medicine.quantity > Medicine.reorder_level)
    result = _page(query, Medicine, db, page, page_size)
    result["items"] = [MedicineRead.model_validate(item).model_dump() | {"stock_status": "expired" if item.expiry_date < date.today() else "low" if item.quantity <= item.reorder_level else "healthy"} for item in result["items"]]
    return result


@router.post("/medicines", response_model=MedicineRead, status_code=status.HTTP_201_CREATED)
def create_medicine(payload: MedicineInput, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    _validate_supplier(db, payload.supplier_id)
    if payload.selling_price < payload.purchase_price:
        raise HTTPException(status_code=422, detail="Selling price cannot be lower than purchase price")
    return _save(db, Medicine(**payload.model_dump()))


@router.put("/medicines/{medicine_id}", response_model=MedicineRead)
def update_medicine(medicine_id: int, payload: MedicineInput, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    item = db.get(Medicine, medicine_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Medicine not found")
    _validate_supplier(db, payload.supplier_id)
    if payload.selling_price < payload.purchase_price:
        raise HTTPException(status_code=422, detail="Selling price cannot be lower than purchase price")
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    return _save(db, item)


@router.delete("/medicines/{medicine_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_medicine(medicine_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    item = db.get(Medicine, medicine_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Medicine not found")
    db.delete(item)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="This medicine appears in a transaction and cannot be deleted") from exc


@router.get("/suppliers")
def list_suppliers(q: str = "", page: int = Query(default=1, ge=1), page_size: int = Query(default=12, ge=1, le=100), db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    query = select(Supplier)
    if q.strip():
        term = f"%{q.strip()}%"
        query = query.where(or_(Supplier.name.ilike(term), Supplier.contact_person.ilike(term), Supplier.phone.ilike(term), Supplier.email.ilike(term)))
    return _page(query, Supplier, db, page, page_size)


@router.post("/suppliers", response_model=SupplierRead, status_code=status.HTTP_201_CREATED)
def create_supplier(payload: SupplierInput, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return _save(db, Supplier(**payload.model_dump()))


@router.put("/suppliers/{supplier_id}", response_model=SupplierRead)
def update_supplier(supplier_id: int, payload: SupplierInput, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    item = db.get(Supplier, supplier_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Supplier not found")
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    return _save(db, item)


@router.delete("/suppliers/{supplier_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_supplier(supplier_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    item = db.get(Supplier, supplier_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Supplier not found")
    db.delete(item)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="This supplier has purchase records and cannot be deleted") from exc


@router.get("/customers")
def list_customers(q: str = "", page: int = Query(default=1, ge=1), page_size: int = Query(default=12, ge=1, le=100), db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    query = select(Customer)
    if q.strip():
        term = f"%{q.strip()}%"
        query = query.where(or_(Customer.name.ilike(term), Customer.phone.ilike(term), Customer.email.ilike(term)))
    return _page(query, Customer, db, page, page_size)


@router.post("/customers", response_model=CustomerRead, status_code=status.HTTP_201_CREATED)
def create_customer(payload: CustomerInput, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return _save(db, Customer(**payload.model_dump()))


@router.put("/customers/{customer_id}", response_model=CustomerRead)
def update_customer(customer_id: int, payload: CustomerInput, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    item = db.get(Customer, customer_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    return _save(db, item)


@router.delete("/customers/{customer_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_customer(customer_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    item = db.get(Customer, customer_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    db.delete(item)
    db.commit()


@router.get("/customers/{customer_id}/history")
def customer_history(customer_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    sales = db.scalars(
        select(Sale).where(Sale.customer_id == customer_id)
        .options(joinedload(Sale.items).joinedload(SaleItem.medicine))
        .order_by(Sale.sold_at.desc())
    ).unique().all()
    return {
        "customer": customer.name,
        "total_spend": float(sum((sale.total for sale in sales), start=0)),
        "purchases": [
            {
                "invoice_number": sale.invoice_number,
                "sold_at": sale.sold_at.isoformat(),
                "total": str(sale.total),
                "item_count": len(sale.items),
            }
            for sale in sales
        ],
    }
