import os

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["JWT_SECRET_KEY"] = "test-key-not-for-production-1234567890"
os.environ["BOOTSTRAP_ADMIN_EMAIL"] = "owner@example.com"
os.environ["BOOTSTRAP_ADMIN_PASSWORD"] = "TestOwnerPassword123"

from fastapi.testclient import TestClient

from app.database import Base, engine
from app.main import app


def test_auth_roles_and_staff_registration():
    Base.metadata.drop_all(bind=engine)
    with TestClient(app) as client:
        registered = client.post(
            "/api/auth/register",
            json={"full_name": "Staff Member", "email": "staff@example.com", "password": "StaffPassword123"},
        )
        assert registered.status_code == 201
        assert registered.json()["role"] == "staff"
        assert "hashed_password" not in registered.json()
        assert client.post(
            "/api/auth/register",
            json={"full_name": "Staff Member", "email": "staff@example.com", "password": "StaffPassword123"},
        ).status_code == 409

        staff_token = client.post(
            "/api/auth/token",
            data={"username": "staff@example.com", "password": "StaffPassword123"},
        ).json()["access_token"]
        staff = {"Authorization": f"Bearer {staff_token}"}
        assert client.get("/api/auth/users", headers=staff).status_code == 403
        assert client.get("/api/auth/me", headers=staff).json()["email"] == "staff@example.com"

        admin_token = client.post(
            "/api/auth/token",
            data={"username": "owner@example.com", "password": "TestOwnerPassword123"},
        ).json()["access_token"]
        assert client.get("/api/auth/users", headers={"Authorization": f"Bearer {admin_token}"}).status_code == 200


def test_first_start_keeps_pharmacy_records_empty():
    Base.metadata.drop_all(bind=engine)
    with TestClient(app) as client:
        token = client.post(
            "/api/auth/token",
            data={"username": "owner@example.com", "password": "TestOwnerPassword123"},
        ).json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        assert client.get("/api/medicines", headers=headers).json()["total"] == 0
        assert client.get("/api/suppliers", headers=headers).json()["total"] == 0
        assert client.get("/api/customers", headers=headers).json()["total"] == 0
        summary = client.get("/api/inventory/summary", headers=headers).json()
        assert summary == {
            "total_medicines": 0,
            "units_on_hand": 0,
            "low_stock_count": 0,
            "expired_count": 0,
            "stock_value": 0.0,
        }


def test_purchase_sale_and_inventory_are_transactional():
    Base.metadata.drop_all(bind=engine)
    with TestClient(app) as client:
        token = client.post(
            "/api/auth/token",
            data={"username": "owner@example.com", "password": "TestOwnerPassword123"},
        ).json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        supplier = client.post(
            "/api/suppliers",
            headers=headers,
            json={"name": "Northstar Supply", "phone": "555-0100"},
        ).json()
        medicine = client.post(
            "/api/medicines",
            headers=headers,
            json={
                "name": "Vitamin C 500mg", "category": "Vitamins", "manufacturer": "Northstar Labs",
                "batch_number": "VTC-TEST-1", "supplier_id": supplier["id"],
                "purchase_price": "2.00", "selling_price": "5.00", "quantity": 3,
                "reorder_level": 2, "expiry_date": "2028-12-31",
            },
        ).json()
        customer = client.post(
            "/api/customers",
            headers=headers,
            json={"name": "Jordan Lee", "phone": "555-0101"},
        ).json()

        purchase = client.post(
            "/api/purchases",
            headers=headers,
            json={
                "supplier_id": supplier["id"],
                "items": [{"medicine_id": medicine["id"], "quantity": 4, "unit_price": "2.25"}],
            },
        )
        assert purchase.status_code == 201
        assert purchase.json()["subtotal"] == "9.00"
        purchase_page = client.get("/api/purchases?page=1&page_size=1", headers=headers).json()
        assert purchase_page["total"] == 1
        assert purchase_page["items"][0]["invoice_number"] == purchase.json()["invoice_number"]
        assert client.get("/api/purchases?q=Northstar&page_size=1", headers=headers).json()["total"] == 1
        purchase_page_two = client.get("/api/purchases?page=2&page_size=1", headers=headers).json()
        assert purchase_page_two["total"] == 1
        assert purchase_page_two["items"] == []
        assert client.get("/api/medicines", headers=headers).json()["items"][0]["quantity"] == 7

        sale = client.post(
            "/api/sales",
            headers=headers,
            json={
                "customer_id": customer["id"], "discount": "1.00", "tax_rate": "10",
                "items": [{"medicine_id": medicine["id"], "quantity": 2}],
            },
        )
        assert sale.status_code == 201
        invoice = sale.json()
        assert invoice["subtotal"] == "10.00"
        assert invoice["tax_amount"] == "0.90"
        assert invoice["total"] == "9.90"
        assert invoice["items"][0]["medicine_name"] == "Vitamin C 500mg"
        assert client.get("/api/medicines", headers=headers).json()["items"][0]["quantity"] == 5
        history = client.get(f"/api/customers/{customer['id']}/history", headers=headers).json()
        assert history["purchases"][0]["invoice_number"] == invoice["invoice_number"]
        assert history["purchases"][0]["item_count"] == 1

        failed_sale = client.post(
            "/api/sales",
            headers=headers,
            json={
                "items": [
                    {"medicine_id": medicine["id"], "quantity": 1},
                    {"medicine_id": 9999, "quantity": 1},
                ],
            },
        )
        assert failed_sale.status_code == 404
        assert client.get("/api/medicines", headers=headers).json()["items"][0]["quantity"] == 5
        sales_page = client.get("/api/sales?page=1&page_size=1", headers=headers).json()
        assert sales_page["total"] == 1
        assert sales_page["items"][0]["invoice_number"] == invoice["invoice_number"]
        assert client.get("/api/sales?q=Jordan&page_size=1", headers=headers).json()["total"] == 1
        sales_page_two = client.get("/api/sales?page=2&page_size=1", headers=headers).json()
        assert sales_page_two["total"] == 1
        assert sales_page_two["items"] == []
        report = client.get("/api/reports/summary", headers=headers).json()
        assert report["sales_total"] == 9.9
        assert report["purchases_total"] == 9.0
        assert "sales_less_purchases" in report


def test_sale_rejects_expired_and_over_discount():
    Base.metadata.drop_all(bind=engine)
    with TestClient(app) as client:
        token = client.post(
            "/api/auth/token",
            data={"username": "owner@example.com", "password": "TestOwnerPassword123"},
        ).json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        medicine = client.post(
            "/api/medicines",
            headers=headers,
            json={
                "name": "Expired Tablet", "category": "Pain relief", "manufacturer": "Example Labs",
                "batch_number": "EXP-TEST-1", "purchase_price": "1.00",
                "selling_price": "3.00", "quantity": 10, "expiry_date": "2020-01-01",
            },
        ).json()
        expired = client.post(
            "/api/sales",
            headers=headers,
            json={"items": [{"medicine_id": medicine["id"], "quantity": 1}]},
        )
        assert expired.status_code == 409
        assert client.get("/api/medicines", headers=headers).json()["items"][0]["quantity"] == 10

        medicine["expiry_date"] = "2028-12-31"
        updated = {key: value for key, value in medicine.items() if key != "id"}
        client.put(f"/api/medicines/{medicine['id']}", headers=headers, json=updated)
        discounted = client.post(
            "/api/sales",
            headers=headers,
            json={"discount": "99.00", "items": [{"medicine_id": medicine["id"], "quantity": 1}]},
        )
        assert discounted.status_code == 422
        assert client.get("/api/medicines", headers=headers).json()["items"][0]["quantity"] == 10
