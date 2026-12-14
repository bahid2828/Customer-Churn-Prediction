import streamlit as st
import os
import joblib
import pandas as pd

# Project folder ka path
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Model aur scaler load karo
model_path = os.path.join(BASE_DIR, "Notebooks", "churn_model.pkl")
scaler_path = os.path.join(BASE_DIR, "Notebooks", "scaler.pkl")

model = joblib.load(model_path)
scaler = joblib.load(scaler_path)

# Load dataset for dashboard
data_path = os.path.join(
    BASE_DIR,
    "Data",
    "WA_Fn-UseC_-Telco-Customer-Churn.csv"
)

df = pd.read_csv(data_path)
feature_path = os.path.join(BASE_DIR, "Notebooks", "feature_columns.pkl")

feature_columns = joblib.load(feature_path)

st.set_page_config(
    page_title="Customer Churn Prediction",
    page_icon="🔮",
    layout="wide"
)

# ============================== Styling ==============================
st.markdown(
    """
    <style>
    @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');

    html, body, [class*="css"] {
        font-family: 'Plus Jakarta Sans', -apple-system, Segoe UI, sans-serif;
    }

    /* ---------- App background (soft mesh) ---------- */
    .stApp {
        background:
            radial-gradient(circle at 12% 12%, #eef2ff 0%, transparent 42%),
            radial-gradient(circle at 88% 8%, #fce7f3 0%, transparent 40%),
            radial-gradient(circle at 50% 108%, #e0f2fe 0%, transparent 46%),
            #f7f8fc;
        background-attachment: fixed;
    }
    header[data-testid="stHeader"] { background: transparent; }
    #MainMenu, footer { visibility: hidden; }
    .block-container { padding-top: 2.2rem; padding-bottom: 3rem; max-width: 1200px; }

    /* ---------- Hero ---------- */
    .hero {
        position: relative;
        overflow: hidden;
        background: linear-gradient(120deg, #6366f1, #8b5cf6, #d946ef, #6366f1);
        background-size: 300% 300%;
        animation: heroShift 12s ease infinite;
        border-radius: 26px;
        padding: 3rem 2rem 2.8rem 2rem;
        text-align: center;
        color: #ffffff;
        box-shadow: 0 24px 60px -18px rgba(99, 102, 241, 0.65);
        margin-bottom: 2rem;
    }
    .hero::after {
        content: "";
        position: absolute;
        inset: 0;
        background-image:
            radial-gradient(circle at 20% 30%, rgba(255,255,255,0.22) 0, transparent 35%),
            radial-gradient(circle at 80% 70%, rgba(255,255,255,0.16) 0, transparent 38%);
        pointer-events: none;
    }
    @keyframes heroShift {
        0%   { background-position: 0% 50%; }
        50%  { background-position: 100% 50%; }
        100% { background-position: 0% 50%; }
    }
    .hero-badge {
        display: inline-block;
        background: rgba(255, 255, 255, 0.18);
        border: 1px solid rgba(255, 255, 255, 0.35);
        padding: 0.35rem 0.95rem;
        border-radius: 999px;
        font-size: 0.8rem;
        font-weight: 600;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        margin-bottom: 1rem;
        backdrop-filter: blur(6px);
    }
    .hero h1 {
        position: relative;
        z-index: 1;
        color: #ffffff;
        font-size: 2.6rem;
        font-weight: 800;
        letter-spacing: -0.02em;
        margin: 0 0 0.6rem 0;
    }
    .hero p {
        position: relative;
        z-index: 1;
        color: rgba(255, 255, 255, 0.92);
        font-size: 1.05rem;
        max-width: 620px;
        margin: 0 auto;
    }

    /* ---------- Section titles ---------- */
    .section-title {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 1.15rem;
        font-weight: 700;
        color: #1e293b;
        letter-spacing: -0.01em;
        margin: 0.5rem 0 1rem 0;
    }
    .section-title::before {
        content: "";
        width: 6px;
        height: 22px;
        border-radius: 999px;
        background: linear-gradient(180deg, #6366f1, #d946ef);
    }

    /* ---------- Stat cards ---------- */
    .stat-card {
        display: flex;
        align-items: center;
        gap: 1rem;
        background: rgba(255, 255, 255, 0.75);
        backdrop-filter: blur(14px);
        border: 1px solid rgba(255, 255, 255, 0.85);
        border-radius: 18px;
        padding: 1.2rem 1.3rem;
        box-shadow: 0 12px 34px -14px rgba(30, 41, 59, 0.28);
        transition: transform 0.2s ease, box-shadow 0.2s ease;
        height: 100%;
    }
    .stat-card:hover {
        transform: translateY(-4px);
        box-shadow: 0 22px 44px -16px rgba(30, 41, 59, 0.35);
    }
    .stat-icon {
        flex: 0 0 auto;
        width: 48px;
        height: 48px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.35rem;
        border-radius: 14px;
        color: #ffffff;
    }
    .stat-label {
        font-size: 0.78rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #64748b;
        margin-bottom: 0.2rem;
    }
    .stat-value {
        font-size: 1.7rem;
        font-weight: 800;
        color: #0f172a;
        line-height: 1.05;
    }
    .ic-indigo { background: linear-gradient(135deg, #6366f1, #818cf8); }
    .ic-rose   { background: linear-gradient(135deg, #f43f5e, #fb7185); }
    .ic-emerald{ background: linear-gradient(135deg, #10b981, #34d399); }
    .ic-amber  { background: linear-gradient(135deg, #f59e0b, #fbbf24); }

    /* ---------- Input panel ---------- */
    div[data-testid="stVerticalBlockBorderWrapper"] {
        background: rgba(255, 255, 255, 0.8);
        backdrop-filter: blur(14px);
        border: 1px solid rgba(255, 255, 255, 0.9);
        border-radius: 22px;
        box-shadow: 0 18px 48px -20px rgba(30, 41, 59, 0.28);
        padding: 1.4rem 1.6rem;
    }
    .panel-heading {
        font-size: 0.98rem;
        font-weight: 700;
        color: #4338ca;
        margin: 0.4rem 0 0.7rem 0;
        padding-bottom: 0.4rem;
        border-bottom: 1px dashed #e2e8f0;
    }

    /* ---------- Widgets ---------- */
    label[data-testid="stWidgetLabel"] p {
        font-weight: 600 !important;
        color: #334155 !important;
        font-size: 0.86rem !important;
    }
    div[data-baseweb="select"] > div {
        border-radius: 12px !important;
        border: 1px solid #e2e8f0 !important;
        background: #f8fafc !important;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    div[data-baseweb="select"] > div:hover {
        border-color: #c7d2fe !important;
    }
    div[data-baseweb="select"] > div:focus-within {
        border-color: #8b5cf6 !important;
        box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.16) !important;
    }
    div[data-testid="stNumberInput"] input {
        border-radius: 12px !important;
        border: 1px solid #e2e8f0 !important;
        background: #f8fafc !important;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    div[data-testid="stNumberInput"] input:focus {
        border-color: #8b5cf6 !important;
        box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.16) !important;
    }
    div[data-testid="stNumberInput"] button {
        background: #f1f5f9 !important;
        border: none !important;
    }

    /* ---------- Button ---------- */
    .stButton > button {
        background: linear-gradient(120deg, #6366f1, #8b5cf6, #d946ef);
        background-size: 200% 200%;
        color: #ffffff;
        border: none;
        border-radius: 14px;
        padding: 0.85rem 1.4rem;
        font-weight: 700;
        font-size: 1.02rem;
        letter-spacing: 0.01em;
        width: 100%;
        transition: transform 0.18s ease, box-shadow 0.18s ease, background-position 0.5s ease;
        box-shadow: 0 16px 34px -12px rgba(139, 92, 246, 0.75);
    }
    .stButton > button:hover {
        transform: translateY(-3px);
        background-position: 100% 50%;
        box-shadow: 0 22px 44px -12px rgba(139, 92, 246, 0.85);
        color: #ffffff;
    }
    .stButton > button:active { transform: translateY(-1px); }

    /* ---------- Result ---------- */
    .result-panel {
        position: relative;
        overflow: hidden;
        border-radius: 22px;
        padding: 1.8rem 1.9rem;
        color: #ffffff;
        box-shadow: 0 24px 56px -20px rgba(15, 23, 42, 0.55);
        margin-bottom: 1rem;
    }
    .result-churn { background: linear-gradient(125deg, #f43f5e, #ef4444, #b91c1c); }
    .result-stay  { background: linear-gradient(125deg, #059669, #10b981, #14b8a6); }
    .result-panel .verdict {
        font-size: 1.6rem;
        font-weight: 800;
        letter-spacing: -0.01em;
        margin: 0 0 0.35rem 0;
    }
    .result-panel .meta {
        font-size: 0.98rem;
        opacity: 0.96;
        margin: 0;
    }
    .prob-wrap {
        background: rgba(255, 255, 255, 0.28);
        border-radius: 999px;
        height: 14px;
        margin-top: 1.1rem;
        overflow: hidden;
    }
    .prob-fill {
        height: 100%;
        border-radius: 999px;
        background: #ffffff;
        box-shadow: 0 0 12px rgba(255, 255, 255, 0.8);
    }
    </style>
    """,
    unsafe_allow_html=True
)


def stat_card(icon, icon_class, label, value):
    return (
        f'<div class="stat-card">'
        f'<div class="stat-icon {icon_class}">{icon}</div>'
        f'<div><div class="stat-label">{label}</div>'
        f'<div class="stat-value">{value}</div></div>'
        f'</div>'
    )


# ============================== Hero ==============================
st.markdown(
    """
    <div class="hero">
        <div class="hero-badge"></div>
        <h1>Customer Churn Prediction</h1>
        <p>An intelligent machine learning system that identifies customers
        who are likely to leave a service — before they do.</p>
    </div>
    """,
    unsafe_allow_html=True
)

# ============================== Dashboard Metrics ==============================
total_customers = len(df)
churned_customers = (df["Churn"] == "Yes").sum()
retained_customers = total_customers - churned_customers
churn_rate = (churned_customers / total_customers) * 100

st.markdown('<div class="section-title">Customer Overview</div>', unsafe_allow_html=True)

m1, m2, m3, m4 = st.columns(4)
m1.markdown(stat_card("👥", "ic-indigo", "Total Customers", f"{total_customers:,}"), unsafe_allow_html=True)
m2.markdown(stat_card("📉", "ic-rose", "Churned Customers", f"{churned_customers:,}"), unsafe_allow_html=True)
m3.markdown(stat_card("🤝", "ic-emerald", "Retained Customers", f"{retained_customers:,}"), unsafe_allow_html=True)
m4.markdown(stat_card("⚡", "ic-amber", "Churn Rate", f"{churn_rate:.2f}%"), unsafe_allow_html=True)

st.write("")

# ============================== Input Form ==============================
st.markdown('<div class="section-title">Enter Customer Details</div>', unsafe_allow_html=True)

with st.container(border=True):
    st.markdown('<div class="panel-heading">👤 Personal Information</div>', unsafe_allow_html=True)
    p1, p2, p3, p4 = st.columns(4)
    gender = p1.selectbox("Gender", ["Male", "Female"])
    senior_citizen = p2.selectbox("Senior Citizen", [0, 1])
    partner = p3.selectbox("Partner", ["Yes", "No"])
    dependents = p4.selectbox("Dependents", ["Yes", "No"])

    st.markdown('<div class="panel-heading">📱 Services Information</div>', unsafe_allow_html=True)
    s1, s2, s3 = st.columns(3)
    phone_service = s1.selectbox("Phone Service", ["Yes", "No"])
    multiple_lines = s2.selectbox("Multiple Lines", ["No phone service", "Yes", "No"])
    internet_service = s3.selectbox("Internet Service", ["DSL", "Fiber optic", "No"])

    s4, s5, s6 = st.columns(3)
    online_security = s4.selectbox("Online Security", ["No internet service", "Yes", "No"])
    online_backup = s5.selectbox("Online Backup", ["No internet service", "Yes", "No"])
    device_protection = s6.selectbox("Device Protection", ["No internet service", "Yes", "No"])

    s7, s8 = st.columns(2)
    tech_support = s7.selectbox("Tech Support", ["No internet service", "Yes", "No"])
    streaming_tv = s8.selectbox("Streaming TV", ["No internet service", "Yes", "No"])

    streaming_movies = st.selectbox("Streaming Movies", ["No internet service", "Yes", "No"])

    st.markdown('<div class="panel-heading">💳 Account Information</div>', unsafe_allow_html=True)
    a1, a2 = st.columns(2)
    contract = a1.selectbox("Contract", ["Month-to-month", "One year", "Two year"])
    paperless_billing = a2.selectbox("Paperless Billing", ["Yes", "No"])

    a3, a4, a5, a6 = st.columns(4)
    payment_method = a3.selectbox(
        "Payment Method",
        [
            "Electronic check",
            "Mailed check",
            "Bank transfer (automatic)",
            "Credit card (automatic)"
        ]
    )
    tenure = a4.number_input("Tenure (months)", min_value=0, max_value=100, value=12)
    monthly_charges = a5.number_input("Monthly Charges", min_value=0.0, max_value=1000.0, value=70.0)
    total_charges = a6.number_input("Total Charges", min_value=0.0, max_value=100000.0, value=840.0)

st.write("")

if st.button("🔮  Predict Customer Churn"):

    customer_data = {
        "SeniorCitizen": [senior_citizen],
        "tenure": [tenure],
        "MonthlyCharges": [monthly_charges],
        "TotalCharges": [total_charges],
        "gender": [gender],
        "Partner": [partner],
        "Dependents": [dependents],
        "PhoneService": [phone_service],
        "MultipleLines": [multiple_lines],
        "InternetService": [internet_service],
        "OnlineSecurity": [online_security],
        "OnlineBackup": [online_backup],
        "DeviceProtection": [device_protection],
        "TechSupport": [tech_support],
        "StreamingTV": [streaming_tv],
        "StreamingMovies": [streaming_movies],
        "Contract": [contract],
        "PaperlessBilling": [paperless_billing],
        "PaymentMethod": [payment_method]
    }

    customer_df = pd.DataFrame(customer_data)
    customer_encoded = pd.get_dummies(customer_df)

    customer_encoded = customer_encoded.astype(int)
    customer_encoded = customer_encoded.reindex(
        columns=feature_columns,
        fill_value=0
    )

    customer_scaled = scaler.transform(customer_encoded)
    prediction = model.predict(customer_scaled)[0]

    probability = model.predict_proba(customer_scaled)[0][1]

    # Risk level (same thresholds as before)
    if probability < 0.30:
        risk_label = "Low"
        risk_color = "#10b981"
    elif probability < 0.60:
        risk_label = "Medium"
        risk_color = "#f59e0b"
    else:
        risk_label = "High"
        risk_color = "#ef4444"

    if prediction == 1:
        panel_class = "result-churn"
        verdict = "⚠️ Customer is likely to Churn"
    else:
        panel_class = "result-stay"
        verdict = "✅ Customer is likely to Stay"

    prob_pct = probability * 100

    st.markdown('<div class="section-title">Prediction Result</div>', unsafe_allow_html=True)

    st.markdown(
        f"""
        <div class="result-panel {panel_class}">
            <p class="verdict">{verdict}</p>
            <p class="meta">Churn Probability: <b>{prob_pct:.2f}%</b> &nbsp;•&nbsp;
            Risk Level: <b>{risk_label}</b></p>
            <div class="prob-wrap"><div class="prob-fill" style="width:{prob_pct:.2f}%;"></div></div>
        </div>
        """,
        unsafe_allow_html=True
    )

    r1, r2 = st.columns(2)
    r1.markdown(
        f'<div class="stat-card"><div class="stat-icon" style="background:{risk_color};">🎯</div>'
        f'<div><div class="stat-label">Risk Level</div>'
        f'<div class="stat-value" style="color:{risk_color};">{risk_label}</div></div></div>',
        unsafe_allow_html=True
    )
    r2.markdown(
        stat_card("📊", "ic-indigo", "Churn Probability", f"{prob_pct:.2f}%"),
        unsafe_allow_html=True
    )
