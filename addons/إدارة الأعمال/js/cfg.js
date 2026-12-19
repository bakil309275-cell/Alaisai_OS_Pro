'use strict';
const CFG = {
 "id": "biz",
 "name": "إدارة الأعمال",
 "tagline": "إدارة الأعمال",
 "glyph": "grid",
 "kinds": [
  "ورشة",
  "مصنع",
  "محل تجاري",
  "مكتب خدمات",
  "مقاول",
  "مورّد",
  "نشاط آخر"
 ],
 "profileExtra": [
  {
   "n": "lic",
   "l": "رقم السجل التجاري"
  },
  {
   "n": "addr",
   "l": "العنوان"
  }
 ],
 "lists": [
  {
   "id": "items",
   "title": "الأصناف والخدمات",
   "single": "صنف",
   "primary": "name",
   "sub": [
    "cat",
    "unit"
   ],
   "badge": "price",
   "filter": "cat",
   "stock": {
    "qty": "qty",
    "min": "min",
    "exp": "expiry"
   },
   "fields": [
    {
     "n": "name",
     "l": "اسم الصنف أو الخدمة",
     "req": true
    },
    {
     "n": "cat",
     "l": "التصنيف",
     "t": "select",
     "o": [
      "منتج",
      "قطعة غيار",
      "مادة خام",
      "خدمة",
      "عمل يدوي",
      "أخرى"
     ],
     "half": true
    },
    {
     "n": "unit",
     "l": "الوحدة",
     "half": true,
     "ph": "قطعة، متر، ساعة…"
    },
    {
     "n": "qty",
     "l": "الكمية المتوفرة",
     "t": "number",
     "half": true
    },
    {
     "n": "min",
     "l": "حد التنبيه عند النفاد",
     "t": "number",
     "half": true
    },
    {
     "n": "cost",
     "l": "سعر التكلفة",
     "t": "money",
     "half": true
    },
    {
     "n": "price",
     "l": "سعر البيع",
     "t": "money",
     "half": true
    },
    {
     "n": "expiry",
     "l": "تاريخ الانتهاء (إن وجد)",
     "t": "date"
    },
    {
     "n": "note",
     "l": "ملاحظات",
     "t": "textarea",
     "rows": 2
    }
   ]
  },
  {
   "id": "purchases",
   "title": "المشتريات والمصروفات",
   "single": "بند",
   "primary": "what",
   "sub": [
    "kind",
    "supplier"
   ],
   "badge": "amount",
   "filter": "kind",
   "fields": [
    {
     "n": "what",
     "l": "البند",
     "req": true,
     "ph": "مثال: خامات، إيجار، رواتب، وقود…"
    },
    {
     "n": "kind",
     "l": "النوع",
     "t": "select",
     "o": [
      "مشتريات",
      "مصروف تشغيل",
      "رواتب",
      "إيجار",
      "نقل",
      "أخرى"
     ],
     "half": true
    },
    {
     "n": "supplier",
     "l": "المورّد أو الجهة",
     "half": true
    },
    {
     "n": "amount",
     "l": "المبلغ",
     "t": "money",
     "half": true
    },
    {
     "n": "paid",
     "l": "المدفوع",
     "t": "money",
     "half": true
    },
    {
     "n": "day",
     "l": "التاريخ",
     "t": "date"
    },
    {
     "n": "note",
     "l": "ملاحظات",
     "t": "textarea",
     "rows": 2
    }
   ]
  }
 ],
 "book": {
  "tab": "الأعمال والطلبات",
  "single": "عمل",
  "nameLabel": "اسم العميل",
  "itemLabel": "الصنف أو الخدمة",
  "itemFrom": "items",
  "qtyLabel": "الكمية",
  "dateLabel": "موعد التسليم",
  "statuses": [
   "جديد",
   "قيد التنفيذ",
   "مكتمل",
   "ملغي"
  ],
  "open": [
   "جديد",
   "قيد التنفيذ"
  ],
  "done": "مكتمل",
  "closed": [
   "ملغي",
   "مكتمل"
  ],
  "upcoming": "أعمال قادمة التسليم",
  "empty": "سجّل أعمال العملاء وطلباتهم ومبيعاتك، واحسب المتفق عليه والمدفوع والمتبقي مع سند لكل دفعة وكشف حساب لكل عميل."
 },
 "postKinds": [
  "عرض",
  "إعلان",
  "منتج جديد"
 ],
 "fin": {
  "list": "purchases",
  "amount": "amount",
  "paid": "paid"
 },
 "searchHint": "ابحث عن صنف أو خدمة أو عميل أو مورّد…",
 "terms": {
  "active": "أكثر العملاء تعاملاً"
 },
 "emoji": "🧾",
 "intro": "متوفر لدينا:"
};
CFG.draft = (r, l) => CFG.emoji + ' ' + CFG.intro + ' ' + r[l.primary];
