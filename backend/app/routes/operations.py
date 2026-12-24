from datetime import date, datetime, time
from decimal import Decimal, ROUND_HALF_UP
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Customer, Medicine, Purchase, PurchaseItem, Sale, SaleItem, Supplier, User
from app.schemas import PageResult, PurchaseCreate, PurchaseRead, SaleCreate, SaleRead
from app.security import get_current_user


router = APIRouter(prefix="/api", tags=["sales and purchasing"])
CENT = Decimal("0.01")


def _money(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def _invoice(prefix: str) -> str:
    return f"{prefix}-{datetime.now():%y%m%d}-{uuid4().hex[:6].upper()}"


def _lock_medicines(db: Session, medicine_ids: list[int]) -> dict[int, Medicine]:
    locked = db.scalars(
        select(Medicine).where(Medicine.id.in_(medicine_ids)).order_by(Medicine.id).with_for_update()
    ).all()
    by_id = {medicine.id: medicine for medicine in locked}
    missing = next((medicine_id for medicine_id in medicine_ids if medicine_id not in by_id), None)
    if missing is not None:
        raise HTTPException(status_code=404, detail=f"Medicine {missing} not found")
    return by_id


@router.post("/purchases", response_model=PurchaseRead, status_code=status.HTTP_201_CREATED)
def create_purchase(payload: PurchaseCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    supplier = db.get(Supplier, payload.supplier_id)
    if supplier is None:
        raise HTTPException(status_code=404, detail="Supplier not found")
    purchase = Purchase(
        invoice_number=_invoice("PUR"),
        supplier_id=supplier.id,
        user_id=user.id,
        subtotal=Decimal("0"),
        notes=payload.notes,
    )
    subtotal = Decimal("0")
    try:
        db.add(purchase)
        db.flush()
        medicines = _lock_medicines(db, [line.medicine_id for line in payload.items])
        for line in payload.items:
            medicine = medicines[line.medicine_id]
            if medicine.quantity + line.quantity > 2_000_000:
                raise HTTPException(status_code=422, detail=f"Purchase would exceed the stock limit for {medicine.name}")
            medicine.quantity += line.quantity
            medicine.purchase_price = line.unit_price
            line_total = _money(line.unit_price * line.quantity)
            subtotal += line_total
            purchase.items.append(PurchaseItem(
                medicine_id=medicine.id,
                quantity=line.quantity,
                unit_price=line.unit_price,
                line_total=line_total,
            ))
        purchase.subtotal = _money(subtotal)
        db.commit()
        db.refresh(purchase)
    except Exception:
        db.rollback()
        raise
    return purchase


@router.get("/purchases", response_model=PageResult[PurchaseRead])
def list_purchases(
    q: str = "",
    start_date: date | None = None,
    end_date: date | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    query = select(Purchase).options(joinedload(Purchase.items).joinedload(PurchaseItem.medicine))
    if q.strip():
        term = f"%{q.strip()}%"
        query = query.join(Supplier).where(or_(Purchase.invoice_number.ilike(term), Supplier.name.ilike(term)))
    if start_date:
        query = query.where(Purchase.purchased_at >= datetime.combine(start_date, time.min))
    if end_date:
        query = query.where(Purchase.purchased_at < datetime.combine(end_date.fromordinal(end_date.toordinal() + 1), time.min))
    total = db.scalar(select(func.count()).select_from(query.order_by(None).subquery())) or 0
    items = list(db.scalars(query.order_by(Purchase.purchased_at.desc()).offset((page - 1) * page_size).limit(page_size)).unique().all())
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.get("/purchases/{purchase_id}", response_model=PurchaseRead)
def get_purchase(purchase_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    purchase = db.scalar(
        select(Purchase).where(Purchase.id == purchase_id)
        .options(joinedload(Purchase.items).joinedload(PurchaseItem.medicine))
    )
    if purchase is None:
        raise HTTPException(status_code=404, detail="Purchase not found")
    return purchase


@router.post("/sales", response_model=SaleRead, status_code=status.HTTP_201_CREATED)
def create_sale(payload: SaleCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if payload.customer_id is not None and db.get(Customer, payload.customer_id) is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    sale = Sale(
        invoice_number=_invoice("INV"),
        customer_id=payload.customer_id,
        user_id=user.id,
        subtotal=Decimal("0"),
        discount=payload.discount,
        tax_rate=payload.tax_rate,
        tax_amount=Decimal("0"),
        total=Decimal("0"),
        payment_method=payload.payment_method,
        notes=payload.notes,
    )
    subtotal = Decimal("0")
    try:
        db.add(sale)
        db.flush()
        medicines = _lock_medicines(db, [line.medicine_id for line in payload.items])
        for line in payload.items:
            medicine = medicines[line.medicine_id]
            if medicine.expiry_date < date.today():
                raise HTTPException(status_code=409, detail=f"{medicine.name} is expired and cannot be sold")
            if medicine.quantity < line.quantity:
                raise HTTPException(status_code=409, detail=f"Insufficient stock for {medicine.name}; {medicine.quantity} available")
            medicine.quantity -= line.quantity
            line_total = _money(medicine.selling_price * line.quantity)
            subtotal += line_total
            sale.items.append(SaleItem(
                medicine_id=medicine.id,
                quantity=line.quantity,
                unit_price=medicine.selling_price,
                line_total=line_total,
            ))
        sale.subtotal = _money(subtotal)
        if sale.discount > sale.subtotal:
            raise HTTPException(status_code=422, detail="Discount cannot exceed the subtotal")
        taxable = sale.subtotal - sale.discount
        sale.tax_amount = _money(taxable * sale.tax_rate / Decimal("100"))
        sale.total = _money(taxable + sale.tax_amount)
        db.commit()
        db.refresh(sale)
    except Exception:
        db.rollback()
        raise
    return sale


@router.get("/sales", response_model=PageResult[SaleRead])
def list_sales(
    q: str = "",
    start_date: date | None = None,
    end_date: date | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    query = select(Sale).options(joinedload(Sale.items).joinedload(SaleItem.medicine))
    if q.strip():
        term = f"%{q.strip()}%"
        query = query.outerjoin(Customer).where(or_(Sale.invoice_number.ilike(term), Customer.name.ilike(term)))
    if start_date:
        query = query.where(Sale.sold_at >= datetime.combine(start_date, time.min))
    if end_date:
        query = query.where(Sale.sold_at < datetime.combine(end_date.fromordinal(end_date.toordinal() + 1), time.min))
    total = db.scalar(select(func.count()).select_from(query.order_by(None).subquery())) or 0
    items = list(db.scalars(query.order_by(Sale.sold_at.desc()).offset((page - 1) * page_size).limit(page_size)).unique().all())
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.get("/sales/{sale_id}", response_model=SaleRead)
def get_sale(sale_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    sale = db.scalar(
        select(Sale).where(Sale.id == sale_id)
        .options(joinedload(Sale.items).joinedload(SaleItem.medicine))
    )
    if sale is None:
        raise HTTPException(status_code=404, detail="Sale not found")
    return sale


@router.get("/inventory")
def inventory(
    q: str = "",
    stock_status: str | None = Query(default=None, pattern="^(low|healthy|expired)$"),
    sort_by: str = Query(default="name", pattern="^(name|quantity|expiry_date)$"),
    order: str = Query(default="asc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    query = select(Medicine)
    if q.strip():
        term = f"%{q.strip()}%"
        query = query.where(or_(Medicine.name.ilike(term), Medicine.category.ilike(term), Medicine.batch_number.ilike(term)))
    if stock_status == "expired":
        query = query.where(Medicine.expiry_date < date.today())
    elif stock_status == "low":
        query = query.where(Medicine.expiry_date >= date.today(), Medicine.quantity <= Medicine.reorder_level)
    elif stock_status == "healthy":
        query = query.where(Medicine.expiry_date >= date.today(), Medicine.quantity > Medicine.reorder_level)
    sort_column = {"name": Medicine.name, "quantity": Medicine.quantity, "expiry_date": Medicine.expiry_date}[sort_by]
    query = query.order_by(sort_column.desc() if order == "desc" else sort_column.asc())
    total = db.query(func.count()).select_from(query.subquery()).scalar() or 0
    items = db.scalars(query.offset((page - 1) * page_size).limit(page_size)).all()
    return {
        "items": [
            {
                **{
                    "id": item.id, "name": item.name, "category": item.category, "manufacturer": item.manufacturer,
                    "batch_number": item.batch_number, "barcode": item.barcode, "supplier_id": item.supplier_id,
                    "purchase_price": item.purchase_price, "selling_price": item.selling_price, "quantity": item.quantity,
                    "reorder_level": item.reorder_level, "expiry_date": item.expiry_date,
                    "stock_status": "expired" if item.expiry_date < date.today() else "low" if item.quantity <= item.reorder_level else "healthy",
                    "stock_value": _money(item.purchase_price * item.quantity),
                }
            }
            for item in items
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/inventory/summary")
def inventory_summary(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    today = date.today()
    return {
        "total_medicines": db.scalar(select(func.count(Medicine.id))) or 0,
        "units_on_hand": int(db.scalar(select(func.coalesce(func.sum(Medicine.quantity), 0))) or 0),
        "low_stock_count": db.scalar(select(func.count(Medicine.id)).where(Medicine.expiry_date >= today, Medicine.quantity <= Medicine.reorder_level)) or 0,
        "expired_count": db.scalar(select(func.count(Medicine.id)).where(Medicine.expiry_date < today)) or 0,
        "stock_value": float(db.scalar(select(func.coalesce(func.sum(Medicine.quantity * Medicine.purchase_price), 0))) or 0),
    }
