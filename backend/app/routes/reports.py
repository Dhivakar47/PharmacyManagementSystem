from datetime import date, datetime, time, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Customer, Medicine, Purchase, Sale, Supplier, User
from app.security import get_current_user


router = APIRouter(prefix="/api", tags=["dashboard and reports"])


def _sum(db: Session, statement) -> Decimal:
    return db.scalar(statement) or Decimal("0")


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    today = date.today()
    month_start = today.replace(day=1)
    today_start = datetime.combine(today, time.min)
    tomorrow_start = datetime.combine(today + timedelta(days=1), time.min)
    month_start_dt = datetime.combine(month_start, time.min)

    medicine_count = db.scalar(select(func.count(Medicine.id))) or 0
    available_stock = _sum(db, select(func.sum(Medicine.quantity)))
    stock_value = _sum(db, select(func.sum(Medicine.quantity * Medicine.purchase_price)))
    low_stock_count = db.scalar(select(func.count(Medicine.id)).where(Medicine.quantity <= Medicine.reorder_level, Medicine.expiry_date >= today)) or 0
    expired_count = db.scalar(select(func.count(Medicine.id)).where(Medicine.expiry_date < today)) or 0
    sales_today = _sum(db, select(func.sum(Sale.total)).where(Sale.sold_at >= today_start, Sale.sold_at < tomorrow_start))
    monthly_revenue = _sum(db, select(func.sum(Sale.total)).where(Sale.sold_at >= month_start_dt))

    sales_chart = []
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        start = datetime.combine(day, time.min)
        end = start + timedelta(days=1)
        revenue = _sum(db, select(func.sum(Sale.total)).where(Sale.sold_at >= start, Sale.sold_at < end))
        sales_chart.append({"date": day.isoformat(), "revenue": float(revenue)})

    recent_sales = db.scalars(
        select(Sale).options(joinedload(Sale.customer)).order_by(Sale.sold_at.desc()).limit(5)
    ).unique().all()
    recent_purchases = db.scalars(
        select(Purchase).options(joinedload(Purchase.supplier)).order_by(Purchase.purchased_at.desc()).limit(5)
    ).unique().all()
    recent = [
        {
            "id": f"sale-{sale.id}", "type": "sale", "reference": sale.invoice_number,
            "party": sale.customer.name if sale.customer else "Walk-in customer",
            "amount": float(sale.total), "date": sale.sold_at.isoformat(),
        }
        for sale in recent_sales
    ] + [
        {
            "id": f"purchase-{purchase.id}", "type": "purchase", "reference": purchase.invoice_number,
            "party": purchase.supplier.name, "amount": float(purchase.subtotal), "date": purchase.purchased_at.isoformat(),
        }
        for purchase in recent_purchases
    ]
    recent.sort(key=lambda transaction: transaction["date"], reverse=True)

    low_stock = db.scalars(
        select(Medicine).where(Medicine.quantity <= Medicine.reorder_level, Medicine.expiry_date >= today)
        .order_by(Medicine.quantity.asc()).limit(5)
    ).all()
    expiring_soon = db.scalars(
        select(Medicine).where(Medicine.expiry_date >= today, Medicine.expiry_date <= today + timedelta(days=45))
        .order_by(Medicine.expiry_date.asc()).limit(5)
    ).all()
    return {
        "total_medicines": medicine_count,
        "available_stock": int(available_stock),
        "stock_value": float(stock_value),
        "low_stock_alerts": low_stock_count,
        "expired_medicines": expired_count,
        "total_suppliers": db.scalar(select(func.count(Supplier.id))) or 0,
        "total_customers": db.scalar(select(func.count(Customer.id))) or 0,
        "sales_today": float(sales_today),
        "monthly_revenue": float(monthly_revenue),
        "sales_chart": sales_chart,
        "recent_transactions": recent[:8],
        "low_stock_items": [
            {"id": item.id, "name": item.name, "quantity": item.quantity, "reorder_level": item.reorder_level, "category": item.category}
            for item in low_stock
        ],
        "expiring_soon": [
            {"id": item.id, "name": item.name, "expiry_date": item.expiry_date.isoformat(), "quantity": item.quantity}
            for item in expiring_soon
        ],
    }


@router.get("/reports/summary")
def report_summary(
    start_date: date | None = None,
    end_date: date | None = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    start_date = start_date or date.today().replace(day=1)
    end_date = end_date or date.today()
    if start_date > end_date:
        raise HTTPException(status_code=422, detail="Start date must be on or before end date")
    start = datetime.combine(start_date, time.min)
    end = datetime.combine(end_date + timedelta(days=1), time.min)
    sale_filter = (Sale.sold_at >= start, Sale.sold_at < end)
    purchase_filter = (Purchase.purchased_at >= start, Purchase.purchased_at < end)

    sales_total = _sum(db, select(func.sum(Sale.total)).where(*sale_filter))
    purchases_total = _sum(db, select(func.sum(Purchase.subtotal)).where(*purchase_filter))
    sales_count = db.scalar(select(func.count(Sale.id)).where(*sale_filter)) or 0
    purchase_count = db.scalar(select(func.count(Purchase.id)).where(*purchase_filter)) or 0
    sale_rows = db.execute(
        select(func.date(Sale.sold_at), func.sum(Sale.total)).where(*sale_filter).group_by(func.date(Sale.sold_at)).order_by(func.date(Sale.sold_at))
    ).all()
    purchase_rows = db.execute(
        select(func.date(Purchase.purchased_at), func.sum(Purchase.subtotal)).where(*purchase_filter).group_by(func.date(Purchase.purchased_at)).order_by(func.date(Purchase.purchased_at))
    ).all()
    return {
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "sales_total": float(sales_total),
        "purchases_total": float(purchases_total),
        "sales_less_purchases": float(sales_total - purchases_total),
        "sales_count": sales_count,
        "purchase_count": purchase_count,
        "sales_by_day": [{"date": row[0].isoformat() if hasattr(row[0], "isoformat") else str(row[0]), "total": float(row[1])} for row in sale_rows],
        "purchases_by_day": [{"date": row[0].isoformat() if hasattr(row[0], "isoformat") else str(row[0]), "total": float(row[1])} for row in purchase_rows],
    }
