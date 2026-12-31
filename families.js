// ملخص عائلات: مديات وحراس وروابط مصادر فقط — لا خلايا جداول مصنّع (قيود ترخيص).
// قاعدة محمد: غير الموثّق بمصدر رسمي أو قياس حاسم يختفي من الواجهة تمامًا
// (لا رمادي ولا موسوم) حتى يتوثق فيظهر قابلًا للتصميم. البيانات هنا تبقى
// كاملة داخليًا للبحث؛ الإخفاء في طبقة العرض (isFamilyVisible في app.js
// ونفس الشرط في families.html)، فتوثيق عائلة = usable + مصدر + حالة موثقة.
// مديان مختلفان لا يتناقضان: nozzle = مدى مقاسات العائلة المنشور (قد يتجاوز جدول التصرف،
// مثل #6–26 أو #4–26)، وflowBasis.range = مدى جدول معاملات التصرف (#4–25 لUP3).
// المقاس القابل للاختيار = تقاطع المدين فقط (i-Wob2: ‏#6–25؛ Super Spray: ‏#4–25)،
// فلا يُختار #26 بلا معامل ولا مقاس دون حد العائلة. nozzle: null = مدى العائلة غير
// معروف من مصدر منشور، فيحكم مدى جدول التصرف وحده مع تحذير «غير متحققة» القائم.
const FAMILIES = [
 {
  "id": "senninger.super_spray",
  "brand": "Senninger",
  "name": "Super Spray UP3",
  "system": "senninger_up3",
  "flowBasis": {"kind": "table", "tableId": "senninger_up3", "table": "SENNPAQ II — UP3", "edition": "جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6", "source": "https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf", "range": [4, 25], "text": "جدول Senninger UP3 نفسه؛ #4 و#5 والأنصاف #4.5–16.5 من كتالوج Senninger المتري ديسمبر 2026 ص6، وخارج #4–25 تقريبي موسوم"},
  "psi": [
   6,
   40
  ],
  "nozzle": [
   4,
   26
  ],
  "spacingMaxM": 3.0,
  "flowGpm": [
   0.27,
   29.96
  ],
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "cells",
  "diameterNull": "التصرف وقطر الابتلال رسميان منشوران لمقاسات #5–#12 (جدول تصرف عند 10–40 رطل/بوصة² في كتالوج المصنّع)؛ فوق #12 فقط لا تنشره الشركة ويحيل جدولها لطلب بيانات الأداء من المصنع — بلا استقراء، والتحذير «لا يُحسب هنا» فوق #12 هو السلوك الصحيح",
  "source": "https://www.hunterirrigation.com/irrigation-product/spray-nozzles/super-sprayr-0",
  "sources": [
   {
    "label": "كتالوج Mechanized Irrigation — Super Spray",
    "url": "https://res.cloudinary.com/agrimark/image/upload/v1698405446/uploads/assets/Mechanized-Irrigation-45053e.pdf",
    "edition": "2023، ص17–18",
    "covers": "مظروف العائلة: مقاسات #4–#26، ضغط 6–40 psi، تصرف 0.27–29.96 gpm، حد تباعد أقصى 3.0 م"
   },
   {
    "label": "جدول Solid Set/Nursery (A4) — Hunter",
    "url": "https://www.hunterirrigation.com/sites/default/files/2026-03/senninger-solid-set-nursery-irrigation-products-a4.pdf",
    "edition": "جدول A4 على موقع Hunter؛ ونفس النص في الكتالوج الموثق 2014، منقح 2023-10-04",
    "covers": "جدول تصرف وقطر ابتلال رسمي لمقاسات #5–#12 عند 10–40 psi وينتهي عند #12، ونص: «Other nozzle sizes are available. Consult factory for specific performance data.»"
   }
  ],
  "docNotes": [
   "تصحيح: التصرف وقطر الابتلال رسميان منشوران لمقاسات #5–#12 عند 10–40 psi في كتالوج Hunter؛ فوق #12 فقط لا تنشره الشركة نفسها (الـ null حقيقي لا عيب موقع) والتحذير «لا يُحسب هنا» فوق #12 يبقى كما هو، بلا استقراء",
   "طريقا الحل لو لزم القطر فوق #12: (أ) طلب بيانات الأداء من مصنع Senninger/Hunter — النشرة نفسها تدعو لذلك؛ (ب) قياس ميداني: مساطر 0.91/1.83 م، ضغوط 0.69/1.03/1.38 بار، علب تجميع على شبكة 1 م",
   "قطر الابتلال يدخل في عرض التغطية فقط، ليس في الهيدروليكا"
  ]
 },
 {
  "id": "senninger.ldn_single",
  "brand": "Senninger",
  "name": "LDN Single UP3",
  "system": "senninger_up3",
  "flowBasis": {"kind": "table", "tableId": "senninger_up3", "table": "SENNPAQ II — UP3", "edition": "جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6", "source": "https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf", "range": [4, 25], "text": "جدول Senninger UP3 نفسه؛ #4 و#5 والأنصاف #4.5–16.5 من كتالوج Senninger المتري ديسمبر 2026 ص6، وخارج #4–25 تقريبي موسوم"},
  "psi": [
   6,
   20
  ],
  "nozzle": [
   4,
   26
  ],
  "spacingMaxM": 3.0,
  "usable": true,
  "status": "conflicting",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://res.cloudinary.com/agrimark/image/upload/v1698405446/uploads/assets/Mechanized-Irrigation-45053e.pdf"
 },
 {
  "id": "senninger.ldn_double",
  "brand": "Senninger",
  "name": "LDN Double 66-groove",
  "system": "senninger_up3",
  "flowBasis": {"kind": "table", "tableId": "senninger_up3", "table": "SENNPAQ II — UP3", "edition": "جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6", "source": "https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf", "range": [4, 25], "text": "جدول Senninger UP3 نفسه؛ #4 و#5 والأنصاف #4.5–16.5 من كتالوج Senninger المتري ديسمبر 2026 ص6، وخارج #4–25 تقريبي موسوم"},
  "psi": [
   6,
   20
  ],
  "nozzle": [
   15,
   26
  ],
  "spacingMaxM": 3.0,
  "usable": true,
  "status": "conflicting",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://res.cloudinary.com/agrimark/image/upload/v1698405446/uploads/assets/Mechanized-Irrigation-45053e.pdf"
 },
 {
  "id": "senninger.ldn_triple",
  "brand": "Senninger",
  "name": "LDN Triple 99-groove",
  "system": "senninger_up3",
  "flowBasis": {"kind": "table", "tableId": "senninger_up3", "table": "SENNPAQ II — UP3", "edition": "جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6", "source": "https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf", "range": [4, 25], "text": "جدول Senninger UP3 نفسه؛ #4 و#5 والأنصاف #4.5–16.5 من كتالوج Senninger المتري ديسمبر 2026 ص6، وخارج #4–25 تقريبي موسوم"},
  "psi": [
   6,
   20
  ],
  "nozzle": [
   20,
   26
  ],
  "spacingMaxM": 3.0,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://res.cloudinary.com/agrimark/image/upload/v1698405446/uploads/assets/Mechanized-Irrigation-45053e.pdf"
 },
 {
  "id": "senninger.iwob2",
  "brand": "Senninger",
  "name": "i-Wob2 UP3",
  "system": "senninger_up3",
  "flowBasis": {"kind": "table", "tableId": "senninger_up3", "table": "SENNPAQ II — UP3", "edition": "جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6", "source": "https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf", "range": [4, 25], "text": "جدول Senninger UP3 نفسه؛ #4 و#5 والأنصاف #4.5–16.5 من كتالوج Senninger المتري ديسمبر 2026 ص6، وخارج #4–25 تقريبي موسوم؛ مدى مقاسات العائلة المنشور #6–26 ومدى جدول التصرف #4–25 فالقابل للاختيار تقاطعهما #6–25: لا #4/#5 لهذه العائلة ولا #26 بلا معامل جدول"},
  "psi": [
   6,
   15
  ],
  "nozzle": [6, 26],
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "range_per_deflector_at_h0.91m_only",
  "diameterNull": "لم تُستخرج خلايا مقاس × ضغط",
  "source": "https://res.cloudinary.com/agrimark/image/upload/v1698405446/uploads/assets/Mechanized-Irrigation-45053e.pdf"
 },
 {
  "id": "senninger.iwob2_pc",
  "brand": "Senninger",
  "name": "i-Wob2 Part-Circle",
  "system": "senninger_up3",
  "flowBasis": {"kind": "table", "tableId": "senninger_up3", "table": "SENNPAQ II — UP3", "edition": "جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6", "source": "https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf", "range": [4, 25], "text": "جدول Senninger UP3 نفسه؛ #4 و#5 والأنصاف #4.5–16.5 من كتالوج Senninger المتري ديسمبر 2026 ص6، وخارج #4–25 تقريبي موسوم"},
  "psi": [
   10,
   15
  ],
  "nozzle": [
   7,
   26
  ],
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "radius_range_per_height",
  "diameterNull": "مدى عبر كل المقاسات والضغوط، بلا خلايا مقاس × ضغط",
  "source": "https://agriculture.hunterirrigation.com/sites/senninger.hunterindustries.com/files/senninger-i-wob2pc-install.pdf"
 },
 {
  "id": "senninger.ldn_pc",
  "brand": "Senninger",
  "name": "LDN Part-Circle",
  "system": "senninger_up3",
  "flowBasis": {"kind": "table", "tableId": "senninger_up3", "table": "SENNPAQ II — UP3", "edition": "جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6", "source": "https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf", "range": [4, 25], "text": "جدول Senninger UP3 نفسه؛ #4 و#5 والأنصاف #4.5–16.5 من كتالوج Senninger المتري ديسمبر 2026 ص6، وخارج #4–25 تقريبي موسوم"},
  "psi": [
   6,
   15
  ],
  "nozzle": [
   6,
   18
  ],
  "spacingMaxM": null,
  "usable": true,
  "status": "conflicting",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://www.hunterirrigation.com/irrigation-product/ldnr-spray-sprinklers/ldn-part-circle-deflector-pad"
 },
 {
  "id": "nelson.r3000",
  "brand": "Nelson",
  "name": "R3000 Rotator",
  "system": "nelson_3tn_3nv",
  "flowBasis": {"kind": "table", "tableId": "nelson_3tn_3nv", "table": "3TN/3NV Nozzle Chart", "edition": "طبعة 6/23", "source": "https://nelsonirrigation.com/library/3TN_3NV%20NOZZLE%20CHART.pdf", "range": [9, 50], "text": "جدول Nelson 3TN/3NV نفسه؛ خارج #9–50 تقريبي موسوم"},
  "psi": [
   10,
   50
  ],
  "nozzle": null,
  "spacingMaxM": null,
  "usable": true,
  "status": "conflicting",
  "diameterBasis": "family_range",
  "diameterNull": "نقاط ارتكاز لوحات فقط، انظر بيانات اللوحات",
  "source": "https://static.irrigationparts.eu/manuals/a/1/a116feb5e68379e7f5c0257f9289e6fa22fb56ec.pdf"
 },
 {
  "id": "nelson.d3000",
  "brand": "Nelson",
  "name": "D3000/D3030 Sprayhead",
  "system": "nelson_3tn_3nv",
  "flowBasis": {"kind": "table", "tableId": "nelson_3tn_3nv", "table": "3TN/3NV Nozzle Chart", "edition": "طبعة 6/23", "source": "https://nelsonirrigation.com/library/3TN_3NV%20NOZZLE%20CHART.pdf", "range": [9, 50], "text": "جدول Nelson 3TN/3NV نفسه؛ خارج #9–50 تقريبي موسوم"},
  "psi": [
   6,
   40
  ],
  "nozzle": null,
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "anchors",
  "diameterNull": null,
  "source": "https://nelsonirrigation.com/library/Pivot_D3030-SPRAYHEAD.PDF"
 },
 {
  "id": "nelson.s3000",
  "brand": "Nelson",
  "name": "S3000 Spinner",
  "system": "nelson_3tn_3nv",
  "flowBasis": {"kind": "table", "tableId": "nelson_3tn_3nv", "table": "3TN/3NV Nozzle Chart", "edition": "طبعة 6/23", "source": "https://nelsonirrigation.com/library/3TN_3NV%20NOZZLE%20CHART.pdf", "range": [9, 50], "text": "جدول Nelson 3TN/3NV نفسه؛ خارج #9–50 تقريبي موسوم"},
  "psi": [
   10,
   20
  ],
  "nozzle": null,
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "family_range",
  "diameterNull": null,
  "source": "https://nelsonirrigation.com/library/PIVOT_pocketguide.pdf"
 },
 {
  "id": "nelson.a3000",
  "brand": "Nelson",
  "name": "A3000 Accelerator",
  "system": "nelson_3tn_3nv",
  "flowBasis": {"kind": "table", "tableId": "nelson_3tn_3nv", "table": "3TN/3NV Nozzle Chart", "edition": "طبعة 6/23", "source": "https://nelsonirrigation.com/library/3TN_3NV%20NOZZLE%20CHART.pdf", "range": [9, 50], "text": "جدول Nelson 3TN/3NV نفسه؛ خارج #9–50 تقريبي موسوم"},
  "psi": [
   6,
   15
  ],
  "nozzle": [
   10,
   50
  ],
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "anchors_10psi_no_wind",
  "diameterNull": null,
  "source": "https://nelsonirrigation.com/library/PIVOT_pocketguide.pdf"
 },
 {
  "id": "nelson.o3000",
  "brand": "Nelson",
  "name": "O3000 Orbitor",
  "system": "nelson_3tn_3nv",
  "flowBasis": {"kind": "table", "tableId": "nelson_3tn_3nv", "table": "3TN/3NV Nozzle Chart", "edition": "طبعة 6/23", "source": "https://nelsonirrigation.com/library/3TN_3NV%20NOZZLE%20CHART.pdf", "range": [9, 50], "text": "جدول Nelson 3TN/3NV نفسه؛ خارج #9–50 تقريبي موسوم"},
  "psi": [
   6,
   20
  ],
  "nozzle": null,
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "family_range",
  "diameterNull": null,
  "source": "https://nelsonirrigation.com/library/PIVOT_pocketguide.pdf"
 },
 {
  "id": "nelson.ofx3030",
  "brand": "Nelson",
  "name": "Orbitor FX (3030 only)",
  "system": "nelson_3tn_3nv",
  "flowBasis": {"kind": "table", "tableId": "nelson_3tn_3nv", "table": "3TN/3NV Nozzle Chart", "edition": "طبعة 6/23", "source": "https://nelsonirrigation.com/library/3TN_3NV%20NOZZLE%20CHART.pdf", "range": [9, 50], "text": "جدول Nelson 3TN/3NV نفسه؛ خارج #9–50 تقريبي موسوم"},
  "psi": [
   6,
   10
  ],
  "nozzle": null,
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "family_range",
  "diameterNull": null,
  "source": "https://nelsonirrigation.com/library/PIVOT_pocketguide.pdf"
 },
 {
  "id": "nelson.n3000",
  "brand": "Nelson",
  "name": "N3000 Nutator (legacy)",
  "system": "nelson_3tn_3nv",
  "flowBasis": {"kind": "table", "tableId": "nelson_3tn_3nv", "table": "3TN/3NV Nozzle Chart", "edition": "طبعة 6/23", "source": "https://nelsonirrigation.com/library/3TN_3NV%20NOZZLE%20CHART.pdf", "range": [9, 50], "text": "جدول Nelson 3TN/3NV نفسه؛ خارج #9–50 تقريبي موسوم"},
  "psi": [
   10,
   15
  ],
  "nozzle": null,
  "spacingMaxM": null,
  "usable": false,
  "status": "legacy_edition",
  "diameterBasis": "family_range",
  "diameterNull": null,
  "source": "https://fliphtml5.com/clay/gpwi/Pivot_Pocket_Guide.pdf_-_Nelson_Irrigation/"
 },
 {
  "id": "nelson.pc_rotator",
  "brand": "Nelson",
  "name": "PC-Rotator 3030",
  "system": "nelson_3tn_3nv",
  "flowBasis": {"kind": "table", "tableId": "nelson_3tn_3nv", "table": "3TN/3NV Nozzle Chart", "edition": "طبعة 6/23", "source": "https://nelsonirrigation.com/library/3TN_3NV%20NOZZLE%20CHART.pdf", "range": [9, 50], "text": "جدول Nelson 3TN/3NV نفسه؛ خارج #9–50 تقريبي موسوم"},
  "psi": null,
  "nozzle": null,
  "spacingMaxM": 3.4,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://nelsonirrigation.com/library/Pivot_PART-CIRCLE.PDF"
 },
 {
  "id": "nelson.pc_spinner",
  "brand": "Nelson",
  "name": "PC-Spinner 3030",
  "system": "nelson_3tn_3nv",
  "flowBasis": {"kind": "table", "tableId": "nelson_3tn_3nv", "table": "3TN/3NV Nozzle Chart", "edition": "طبعة 6/23", "source": "https://nelsonirrigation.com/library/3TN_3NV%20NOZZLE%20CHART.pdf", "range": [9, 50], "text": "جدول Nelson 3TN/3NV نفسه؛ خارج #9–50 تقريبي موسوم"},
  "psi": [
   10,
   20
  ],
  "nozzle": [
   14,
   40
  ],
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "anchor",
  "diameterNull": null,
  "source": "https://nelsonirrigation.com/library/Pivot_PART-CIRCLE.PDF"
 },
 {
  "id": "nelson.pc_sprayhead",
  "brand": "Nelson",
  "name": "PC-Sprayhead 3030",
  "system": "nelson_3tn_3nv",
  "flowBasis": {"kind": "table", "tableId": "nelson_3tn_3nv", "table": "3TN/3NV Nozzle Chart", "edition": "طبعة 6/23", "source": "https://nelsonirrigation.com/library/3TN_3NV%20NOZZLE%20CHART.pdf", "range": [9, 50], "text": "جدول Nelson 3TN/3NV نفسه؛ خارج #9–50 تقريبي موسوم"},
  "psi": [
   6,
   20
  ],
  "nozzle": [
   9,
   50
  ],
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "anchors",
  "diameterNull": null,
  "source": "https://nelsonirrigation.com/library/Pivot_PART-CIRCLE.PDF"
 },
 {
  "id": "komet.kpt",
  "brand": "Komet",
  "name": "KPT",
  "system": "komet_rapid_fit",
  "flowBasis": {"kind": "table", "tableId": "komet_rapid_fit", "table": "Rapid Fit Nozzles", "edition": "صفحة المصنّع الحية بلا رقم طبعة؛ Rif. 597 يختلف في #8–#13", "source": "https://www.kometirrigation.com/en/products/rapid-fit-nozzles", "range": [8, 52], "text": "جدول Komet Rapid Fit نفسه؛ #8–#13 متعارضة مع Rif. 597 وخارج #8–52 تقريبي موسوم"},
  "psi": [
   6,
   20
  ],
  "nozzle": [
   10,
   52
  ],
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "manufacturer_model_table",
  "diameterNull": null,
  "source": "https://www.kometirrigation.com/en/products/rapid-fit-nozzles",
  "sources": [
   {
    "label": "جدول التصرف الرسمي الحي — Rapid Fit Nozzles",
    "url": "https://www.kometirrigation.com/en/products/rapid-fit-nozzles",
    "edition": "صفحة المصنّع الحية (بلا رقم طبعة)",
    "covers": "تصرف 45 مقاسًا #8–#52 عند 0.41/0.69/1.03/1.38 بار"
   },
   {
    "label": "Catalog Komet Pivot Products EN_ES A4 — Rif. 597 (قسم Rapid Fit/KPT)",
    "url": "https://a.storyblok.com/f/290953902895530/c392a7c986/catalog-komet-pivot-products-en_es-a4-rif-597.pdf",
    "edition": "Rif. 597 — مرجع Komet الواحد محل Rif. 249/251/387",
    "covers": "جداول Komet كلها في ملف واحد: Rapid Fit وKPT وKPS وKPW بأقسامها الداخلية"
   },
   {
    "label": "كتيب KPT — Rif. 504",
    "url": "https://a.storyblok.com/f/290953902895530/e19805c641/brochure-komet-kpt-a4-rif-504.pdf",
    "edition": "ED. Z24/05",
    "covers": "قطر الرمية وارتفاع الساق لمقاسات #10، #16، #23، #29، #34، #40، #45، #52 — نموذج الشركة المصنعة (Komet Pivot Calculator)"
   }
  ],
  "docNotes": [
   "معامل كل مقاس K(n) من جدول Komet Rapid Fit الرسمي الحي؛ #24 عند 15 psi = 4.01 GPM",
   "النشران يختلفان في #8–#13 فقط (عند 10 psi مقاس #8: 0.37 مقابل 0.31 GPM)؛ المعامل من الجدول الحي ومقاسات #8–#13 موسومة متعارضة المصدر، وحارس العائلة 10–52",
   "قطر الابتلال لمقاسات #10، #16، #23، #29، #34، #40، #45، #52 موسوم «نموذج الشركة المصنعة»"
  ]
 },
 {
  "id": "komet.kpt_peak",
  "brand": "Komet",
  "name": "KPT Peak (up-top)",
  "system": "komet_rapid_fit",
  "flowBasis": {"kind": "table", "tableId": "komet_rapid_fit", "table": "Rapid Fit Nozzles", "edition": "صفحة المصنّع الحية بلا رقم طبعة؛ Rif. 597 يختلف في #8–#13", "source": "https://www.kometirrigation.com/en/products/rapid-fit-nozzles", "range": [8, 52], "text": "جدول Komet Rapid Fit نفسه؛ #8–#13 متعارضة مع Rif. 597 وخارج #8–52 تقريبي موسوم"},
  "psi": [
   6,
   20
  ],
  "nozzle": [
   10,
   52
  ],
  "spacingMaxM": 6.1,
  "usable": true,
  "status": "manufacturer_model",
  "diameterBasis": "table_heights_ft",
  "diameterNull": "الخلايا غير مستخرجة في نقاط الحفظ",
  "source": "https://a.storyblok.com/f/290953902895530/cc5a19a36b/brochure-komet-kpt-peak-us-rif-509.pdf"
 },
 {
  "id": "komet.kps",
  "brand": "Komet",
  "name": "KPS 360 (Precision Spray)",
  "system": "komet_rapid_fit",
  "flowBasis": {"kind": "table", "tableId": "komet_rapid_fit", "table": "Rapid Fit Nozzles", "edition": "صفحة المصنّع الحية بلا رقم طبعة؛ Rif. 597 يختلف في #8–#13", "source": "https://www.kometirrigation.com/en/products/rapid-fit-nozzles", "range": [8, 52], "text": "جدول Komet Rapid Fit نفسه؛ #8–#13 متعارضة مع Rif. 597 وخارج #8–52 تقريبي موسوم"},
  "psi": [
   6,
   20
  ],
  "nozzle": [
   10,
   52
  ],
  "spacingMaxM": 3.4,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "deflector_height_table",
  "diameterNull": null,
  "source": "https://a.storyblok.com/f/290953902895530/c392a7c986/catalog-komet-pivot-products-en_es-a4-rif-597.pdf",
  "sources": [
   {
    "label": "Catalog Komet Pivot Products EN_ES A4 — Rif. 597 (قسم KPS)",
    "url": "https://a.storyblok.com/f/290953902895530/c392a7c986/catalog-komet-pivot-products-en_es-a4-rif-597.pdf",
    "edition": "Rif. 597، قسم KPS ص2 وما بعدها — مرجع Komet الواحد محل Rif. 249/251/387",
    "covers": "KPS مبني على نظام فوهات Rapid Fit؛ قطر رمية وارتفاع ساق لكل ديفلكتور وارتفاع تركيب 0.9/1.8/2.7 م وضغط حتى 1.38 بار، مقاسات #8–#52؛ موديلات LESA وLEPA"
   },
   {
    "label": "جدول التصرف الرسمي الحي — Rapid Fit Nozzles",
    "url": "https://www.kometirrigation.com/en/products/rapid-fit-nozzles",
    "edition": "صفحة المصنّع الحية (بلا رقم طبعة)",
    "covers": "تصرف KPS لكل مقاس = جدول Rapid Fit نفسه، ويخدم KPT وKPS وKPT Peak بجدول واحد"
   }
  ],
  "docNotes": [
   "تصرف KPS لكل مقاس هو جدول Rapid Fit نفسه (منصوص في صفحة المنتج وRif. 597 ص2)؛ جدول واحد يخدم KPT وKPS وKPT Peak، ومقاسات #8–#13 موسومة متعارضة المصدر كما في KPT",
   "KPS 360 مقيّم حتى 2.1 بار لكن جداول قطر الرمية/ارتفاع الساق (D/S) تقف عند 1.38 بار؛ تصاميم KPS هنا مقفولة عند 1.38 بار (20 psi) حيث تنتهي الجداول المنشورة، وما فوقها لا يُستقرأ إلا بنموذج حاسبة Komet الرسمية موسومًا «نموذج الشركة»",
   "جداول LESA في Rif. 512 وLEPA في Rif. 510 (لا روابط منفصلة موثقة هنا؛ موديلاتهما في قسم KPS من Rif. 597)"
  ]
 },
 {
  "id": "komet.kpw",
  "brand": "Komet",
  "name": "KPW (Precision Wave) — نهاية نظام",
  "system": "komet_rapid_fit",
  "flowBasis": {"kind": "official_mm", "table": "KPW — Rif. 597", "edition": "Rif. 597", "source": "https://a.storyblok.com/f/290953902895530/c392a7c986/catalog-komet-pivot-products-en_es-a4-rif-597.pdf", "range": null, "text": "جدول KPW الرسمي بالمليمتر 10–18 مم في Rif. 597 لا يُحجَّم هنا كباقة مخارج؛ أي تحجيم باقة بهذه العائلة تقريبي موسوم ولا يأخذ معامل Rapid Fit"},
  "psi": [
   14.5,
   58
  ],
  "nozzle": null,
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "radius_height_table",
  "diameterNull": null,
  "source": "https://a.storyblok.com/f/290953902895530/c392a7c986/catalog-komet-pivot-products-en_es-a4-rif-597.pdf",
  "endOfSystem": true,
  "sources": [
   {
    "label": "Catalog Komet Pivot Products EN_ES A4 — Rif. 597 (قسم KPW)",
    "url": "https://a.storyblok.com/f/290953902895530/c392a7c986/catalog-komet-pivot-products-en_es-a4-rif-597.pdf",
    "edition": "Rif. 597، قسم KPW — مرجع Komet الواحد محل Rif. 249/251/387",
    "covers": "KPW منشور بالكامل: فوهات 10–18 مم، ضغط 1–4 بار، تصرف 4.0–25.7 م³/ساعة، جداول نصف قطر رمية عند ارتفاعي تركيب 4 م و1.85 م وكل الضغوط، head-up (أبيض) وhead-down (أصفر)"
   }
  ],
  "docNotes": [
   "KPW جهاز توزيع لنهاية النظام، فوهاته بالمليمتر 10–18 مم لا بمقاسات Rapid Fit ‏n/128، فلا يُحجَّم كباقة مخارج هنا؛ توثيقه للاختيار عند الطرف من جداول Rif. 597",
   "لا null في KPW: جداول نصف القطر والتصرف منشورة عند ارتفاعين وكل الضغوط 1–4 بار للوضعين head-up وhead-down"
  ]
 },
 {
  "id": "komet.twin_max",
  "brand": "Komet",
  "name": "Twin Max — مدفع نهاية نظام",
  "system": "komet_rapid_fit",
  "flowBasis": {"kind": "official_mm", "table": "Twin Max — Rif. 622/623", "edition": "Rif. 622/623، ED. Z25/09", "source": "https://a.storyblok.com/f/290953902895530/2537c41209/brochure-komet-twin-max-a4-rif-622.pdf", "range": null, "text": "جدول Twin Max الرسمي بالمليمتر 10–24 مم في Rif. 622/623 لا يُحجَّم هنا كباقة مخارج؛ أي تحجيم باقة بهذه العائلة تقريبي موسوم ولا يأخذ معامل Rapid Fit"},
  "psi": [
   29,
   94
  ],
  "nozzle": null,
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "throw_radius_24deg_table",
  "diameterNull": null,
  "source": "https://a.storyblok.com/f/290953902895530/2537c41209/brochure-komet-twin-max-a4-rif-622.pdf",
  "endOfSystem": true,
  "sources": [
   {
    "label": "كتيب Twin Max المتري — Rif. 622",
    "url": "https://a.storyblok.com/f/290953902895530/2537c41209/brochure-komet-twin-max-a4-rif-622.pdf",
    "edition": "Rif. 622، ED. Z25/09",
    "covers": "جدول أداء زاوية 24°: فوهات 10–24 مم، ضغط 2–6.5 بار، تصرف ونصف قطر رمية بالمتر؛ وقاعدة كل 3° هبوط في الزاوية تقلل الرمية ~3–4%، ومعامل 0.82 لنموذج 18° عند نهاية البيفوت فقط"
   },
   {
    "label": "كتيب Twin Max الأمريكي — Rif. 623",
    "url": "https://a.storyblok.com/f/290953902895530/e5f62feb1b/brochure-komet-twin-max-us-rif-623.pdf",
    "edition": "Rif. 623، ED. Z25/09",
    "covers": "نفس جدول 24° بوحدات أمريكية: قطر ابتلال بالقدم؛ يتفق مع Rif. 622 عند نفس الضغط بانحراف 0.4–1.4% فلا معامل إصدار بين الطبعتين"
   }
  ],
  "docNotes": [
   "الطبعتان متفقتان لا مختلفتان: Rif. 622 متري بنصف قطر بالمتر وRif. 623 أمريكي بقطر بالقدم، والاتفاق عند نفس الضغط بانحراف 0.4–1.4%، فلا حاجة لمعامل إصدار",
   "التصميم من جدول زاوية 24° المنشور، ومعامل 0.82 لنموذج 18° عند نهاية البيفوت فقط كما تنص Komet، وقاعدة كل 3° هبوط في الزاوية تقلل الرمية ~3–4% إرشادية منشورة",
   "نموذج 12° خارج القابل للتصميم: معامل غير منشور بلا قيمة (لا جدول ولا معامل، والقاعدتان تتناقضان 0.84–0.88 مقابل ~0.67)، لحين رد Komet أو قياس ميداني بنفس الفوهة والضغط رأس 24° مقابل 12° على نفس الساق",
   "Twin Max مدفع نهاية نظام بفوهات مليمتر 10–24 مم، لا يُحجَّم كباقة مخارج هنا؛ اختياره عند الطرف من جدولي Rif. 622/623"
  ]
 },
 {
  "id": "komet.kpt_pc180",
  "brand": "Komet",
  "name": "KPT PC180",
  "system": "komet_rapid_fit",
  "flowBasis": {"kind": "none", "table": null, "edition": null, "source": null, "range": null, "text": "لا جدول تصرف رسمي مستقل وجدته الدراسة لهذه العائلة؛ المعادلة الحالية تقريبية موسومة ولا تستعير جدول شركة أخرى"},
  "psi": [
   6,
   20
  ],
  "nozzle": null,
  "spacingMaxM": null,
  "usable": false,
  "status": "unpublished",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://a.storyblok.com/f/290953902895530/0ce80cce68/operating-instruction-kpt-pc180-rif-306.pdf"
 },
 {
  "id": "raintek.rvn",
  "brand": "RainTek",
  "name": "RVN Nozzle",
  "system": "nelson_3tn_3nv",
  "flowBasis": {"kind": "table", "tableId": "raintek_rvn", "table": "RVN Nozzle Chart", "edition": "كتالوج RainTek 2024، ص17", "source": "https://www.raintekglobal.com/uploads/202501/PIVOT-SPRINKLER-CATALOG_1735887041_WNo.pdf", "range": [9, 50], "text": "جدول RainTek RVN نفسه (كتالوج 2024 ص17)؛ خارج #9–50 تقريبي موسوم"},
  "psi": [
   6,
   50
  ],
  "nozzle": [
   9,
   50
  ],
  "spacingMaxM": null,
  "usable": true,
  "status": "rebrand_documented",
  "diameterBasis": null,
  "diameterNull": "فوهة لا رشاش: لا قطر ابتلال لها، والقطر من جسم الرشاش المركبة عليه",
  "source": "https://www.raintekglobal.com/uploads/202501/PIVOT-SPRINKLER-CATALOG_1735887041_WNo.pdf",
  "sources": [
   {
    "label": "كتالوج RainTek Pivot Sprinkler — جدول RVN",
    "url": "https://www.raintekglobal.com/uploads/202501/PIVOT-SPRINKLER-CATALOG_1735887041_WNo.pdf",
    "edition": "كتالوج 2024، ص17 (جدول صورة نقطية بلا طبقة نص)",
    "covers": "جدول تصرف RVN لمقاسات #9–#50؛ نسخة من جدول Nelson 3TN قيمة بقيمة عند 15 psi، فهو إعادة تسمية لا مصدر مستقل ثانٍ"
   },
   {
    "label": "جدول Nelson 3TN/3NV الرسمي",
    "url": "https://nelsonirrigation.com/library/3TN_3NV%20NOZZLE%20CHART.pdf",
    "edition": "طبعة 6/23",
    "covers": "مرجع المقارنة فقط: Nelson 3TN/3NV طبعة 6/23؛ لا يُستخدم معامل Nelson في حساب RVN"
   }
  ],
  "docNotes": [
   "RVN بمعامل كل مقاس من عمود 15 psi في جدول RainTek نفسه بكتالوج 2024 ص17؛ الجدول نسخة Nelson 3TN قيمة بقيمة عند 15 psi بوسم «إعادة تسمية»، فلا يُستخدم معامل Nelson باسم RainTek ولا تُحسب مصدرًا مستقلًا ثانيًا",
   "Nelson 3TN/3NV نفسها بمعامل كل مقاس من جدولها الرسمي طبعة 6/23"
  ]
 },
 {
  "id": "raintek.d3000",
  "brand": "RainTek",
  "name": "D3000 (RTSP-NE-DB/DG/DBG3000)",
  "system": null,
  "flowBasis": {"kind": "none", "table": null, "edition": null, "source": null, "range": null, "text": "لا جدول تصرف رسمي مستقل وجدته الدراسة لهذه العائلة؛ المعادلة الحالية تقريبية موسومة ولا تستعير جدول شركة أخرى"},
  "psi": [
   6,
   40
  ],
  "nozzle": [
   9,
   50
  ],
  "spacingMaxM": null,
  "usable": false,
  "status": "identical_to_oem_unverified",
  "diameterBasis": "family_range",
  "diameterNull": null,
  "source": "https://www.raintekglobal.com/uploads/202501/PIVOT-SPRINKLER-CATALOG_1735887041_WNo.pdf"
 },
 {
  "id": "raintek.iwob",
  "brand": "RainTek",
  "name": "I-Wob RTSP-SE-IWOB",
  "system": null,
  "flowBasis": {"kind": "none", "table": null, "edition": null, "source": null, "range": null, "text": "لا جدول تصرف رسمي مستقل وجدته الدراسة لهذه العائلة؛ المعادلة الحالية تقريبية موسومة ولا تستعير جدول شركة أخرى"},
  "psi": [
   6,
   15
  ],
  "nozzle": [
   6,
   26
  ],
  "spacingMaxM": null,
  "usable": false,
  "status": "identical_to_oem_unverified",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://www.raintekglobal.com/uploads/202501/PIVOT-SPRINKLER-CATALOG_1735887041_WNo.pdf"
 },
 {
  "id": "raintek.ldn",
  "brand": "RainTek",
  "name": "LDN single/double/triple RTSP-SE-LDNS/LDND/LDNT",
  "system": null,
  "flowBasis": {"kind": "none", "table": null, "edition": null, "source": null, "range": null, "text": "لا جدول تصرف رسمي مستقل وجدته الدراسة لهذه العائلة؛ المعادلة الحالية تقريبية موسومة ولا تستعير جدول شركة أخرى"},
  "psi": null,
  "nozzle": null,
  "spacingMaxM": null,
  "usable": false,
  "status": "insufficient_data",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://www.raintekglobal.com/uploads/202501/PIVOT-SPRINKLER-CATALOG_1735887041_WNo.pdf"
 },
 {
  "id": "raintek.super_spray",
  "brand": "RainTek",
  "name": "Super Spray RTSP-SE-SS",
  "system": null,
  "flowBasis": {"kind": "none", "table": null, "edition": null, "source": null, "range": null, "text": "لا جدول تصرف رسمي مستقل وجدته الدراسة لهذه العائلة؛ المعادلة الحالية تقريبية موسومة ولا تستعير جدول شركة أخرى"},
  "psi": null,
  "nozzle": null,
  "spacingMaxM": null,
  "usable": false,
  "status": "insufficient_data",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://www.raintekglobal.com/uploads/202501/PIVOT-SPRINKLER-CATALOG_1735887041_WNo.pdf"
 },
 {
  "id": "raintek.r3000",
  "brand": "RainTek",
  "name": "R3000 RTSP-R3BR/WT/OR/GN",
  "system": null,
  "flowBasis": {"kind": "none", "table": null, "edition": null, "source": null, "range": null, "text": "لا جدول تصرف رسمي مستقل وجدته الدراسة لهذه العائلة؛ المعادلة الحالية تقريبية موسومة ولا تستعير جدول شركة أخرى"},
  "psi": null,
  "nozzle": [
   14,
   50
  ],
  "spacingMaxM": null,
  "usable": false,
  "status": "identical_to_oem_unverified",
  "diameterBasis": "family_range",
  "diameterNull": null,
  "source": "https://www.raintekglobal.com/uploads/202501/PIVOT-SPRINKLER-CATALOG_1735887041_WNo.pdf"
 },
 {
  "id": "raintek.xcel",
  "brand": "RainTek",
  "name": "Xcel Wobbler",
  "system": null,
  "flowBasis": {"kind": "none", "table": null, "edition": null, "source": null, "range": null, "text": "لا جدول تصرف رسمي مستقل وجدته الدراسة لهذه العائلة؛ المعادلة الحالية تقريبية موسومة ولا تستعير جدول شركة أخرى"},
  "psi": [
   10,
   25
  ],
  "nozzle": [
   6,
   14
  ],
  "spacingMaxM": null,
  "usable": false,
  "status": "identical_to_oem_unverified",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": null
 },
 {
  "id": "raintek.rt7025",
  "brand": "RainTek",
  "name": "RT7025RD-1",
  "system": null,
  "flowBasis": {"kind": "none", "table": null, "edition": null, "source": null, "range": null, "text": "لا جدول تصرف رسمي مستقل وجدته الدراسة لهذه العائلة؛ المعادلة الحالية تقريبية موسومة ولا تستعير جدول شركة أخرى"},
  "psi": null,
  "nozzle": null,
  "spacingMaxM": null,
  "usable": false,
  "status": "identical_to_oem_unverified",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": null
 },
 {
  "id": "alwasail.ws2000",
  "brand": "Alwasail",
  "name": "Super Spray WS-2000",
  "system": "alwasail_nozzle",
  "flowBasis": {"kind": "none", "table": null, "edition": null, "source": null, "range": null, "text": "لا جدول تصرف رسمي مستقل وجدته الدراسة لهذه العائلة؛ المعادلة الحالية تقريبية موسومة ولا تستعير جدول شركة أخرى"},
  "psi": null,
  "nozzle": [
   4,
   25
  ],
  "spacingMaxM": null,
  "usable": false,
  "status": "insufficient_data",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://www.alwasail.com/products/super-spray-sprinkler/"
 },
 {
  "id": "alwasail.ws_cps_05",
  "brand": "Alwasail",
  "name": "Center Pivot Spray WS-CPS-05",
  "system": "alwasail_nozzle",
  "flowBasis": {"kind": "none", "table": null, "edition": null, "source": null, "range": null, "text": "لا جدول تصرف رسمي مستقل وجدته الدراسة لهذه العائلة؛ المعادلة الحالية تقريبية موسومة ولا تستعير جدول شركة أخرى"},
  "psi": null,
  "nozzle": [
   5,
   30
  ],
  "spacingMaxM": null,
  "usable": false,
  "status": "insufficient_data",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://www.alwasail.com/products/center-pivot-spray-sprinkler-center-pivot-irrigation/",
  "docNotes": [
   "WS-CPS-05 موجود بمقاسات #5–30 لكن بلا جدول تصرف ولا معامل k منشور، فيبقى تصرفه null ولا يُصمَّم هنا حتى يتوثق بجدول رسمي أو قياس حاسم"
  ]
 },
 {
  "id": "alwasail.ws_pdi",
  "brand": "Alwasail",
  "name": "WS-PDI — مانيفولد تنقيط",
  "system": "alwasail_nozzle",
  "flowBasis": {"kind": "none", "table": null, "edition": null, "source": null, "range": null, "text": "لا جدول تصرف رسمي مستقل وجدته الدراسة لهذه العائلة؛ المعادلة الحالية تقريبية موسومة ولا تستعير جدول شركة أخرى"},
  "psi": null,
  "nozzle": null,
  "spacingMaxM": null,
  "usable": false,
  "status": "insufficient_data",
  "diameterBasis": null,
  "diameterNull": "مانيفولد تنقيط لا رشاش: لا قطر ابتلال له",
  "source": "https://www.alwasail.com/products/pivot-drip-irrigation-system/",
  "docNotes": [
   "WS-PDI مانيفولد تنقيط لا رشاش، وفئة PC dripline مختلفة عن الرشاشات؛ المنشور أقطار وND عند 0.40/0.25 بار فقط",
   "تصرف البواعث ونطاق المعاوضة null؛ الحل منحنى Thabit PC من الوصيل أو قياس 20 باعثًا عند 0.5–2.5 بار، وحتى يتوثق لا يُصمَّم هنا"
  ]
 },
 {
  "id": "senninger.xcel_wobbler_top",
  "brand": "Senninger",
  "name": "Xcel-Wobbler TOP UP3 (2024)",
  "system": "senninger_up3",
  "flowBasis": {"kind": "table", "tableId": "senninger_up3", "table": "SENNPAQ II — UP3", "edition": "جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6", "source": "https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf", "range": [4, 25], "text": "جدول Senninger UP3 نفسه؛ #4 و#5 والأنصاف #4.5–16.5 من كتالوج Senninger المتري ديسمبر 2026 ص6، وخارج #4–25 تقريبي موسوم"},
  "psi": [
   10,
   10
  ],
  "nozzle": [
   6,
   26
  ],
  "spacingMaxM": 6.1,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "range_at_h3.66m_only",
  "diameterNull": "لا خلايا مقاس × ضغط منشورة لجيل UP3؛ وخلايا 2007 لا تملأ المقاسات #15–26 (0600)",
  "source": "https://www.senninger.com/sites/senninger.hunterindustries.com/files/xcel-wobbler-top.pdf"
 },
 {
  "id": "senninger.xcel_wobbler_2007",
  "brand": "Senninger",
  "name": "Xcel-Wobbler pivot pre-UP3 (2007)",
  "system": "senninger_up3",
  "flowBasis": {"kind": "none", "table": null, "edition": null, "source": null, "range": null, "text": "لا جدول تصرف رسمي مستقل وجدته الدراسة لهذه العائلة؛ المعادلة الحالية تقريبية موسومة ولا تستعير جدول شركة أخرى"},
  "psi": [
   10,
   10
  ],
  "nozzle": [
   6,
   14
  ],
  "spacingMaxM": null,
  "usable": false,
  "status": "legacy_edition",
  "diameterBasis": "cells_at_h4m_legacy_generation_only",
  "diameterNull": "جيل قديم؛ لا يُنقل قطره أبدًا إلى سجل UP3 TOP ‏(0600)",
  "source": "http://www.hydrus.co.za/sprinklers/xcelwob/XcelWobPivot.pdf"
 },
 {
  "id": "senninger.xi_wob",
  "brand": "Senninger",
  "name": "Xi-Wob UP3",
  "system": "senninger_up3",
  "flowBasis": {"kind": "table", "tableId": "senninger_up3", "table": "SENNPAQ II — UP3", "edition": "جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6", "source": "https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf", "range": [4, 25], "text": "جدول Senninger UP3 نفسه؛ #4 و#5 والأنصاف #4.5–16.5 من كتالوج Senninger المتري ديسمبر 2026 ص6، وخارج #4–25 تقريبي موسوم"},
  "psi": [
   10,
   15
  ],
  "nozzle": [
   7,
   24
  ],
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": "range_per_deflector_per_clearance_only",
  "diameterNull": "لا خلايا عاكس × مقاس × ضغط × ارتفاع منشورة (0630)",
  "source": "https://stadex.nl/_clientfiles/PDF/02300022-Senninger Xi-Wob productinformatie.pdf"
 },
 {
  "id": "senninger.ldn_mini",
  "brand": "Senninger",
  "name": "LDN Mini Pad UP3",
  "system": "senninger_up3",
  "flowBasis": {"kind": "table", "tableId": "senninger_up3", "table": "SENNPAQ II — UP3", "edition": "جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6", "source": "https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf", "range": [4, 25], "text": "جدول Senninger UP3 نفسه؛ #4 و#5 والأنصاف #4.5–16.5 من كتالوج Senninger المتري ديسمبر 2026 ص6، وخارج #4–25 تقريبي موسوم"},
  "psi": [
   6,
   20
  ],
  "nozzle": [
   4,
   9
  ],
  "spacingMaxM": 2.13,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://static1.squarespace.com/static/57c8abde03596e6a9ab7cbcb/t/57c93376579fb35c8fbbe34d/1472803717090/LDN-UP3-install-sheet.pdf"
 },
 {
  "id": "senninger.ldn_bubbler",
  "brand": "Senninger",
  "name": "LDN Bubbler Pad UP3 (LEPA)",
  "system": "senninger_up3",
  "flowBasis": {"kind": "table", "tableId": "senninger_up3", "table": "SENNPAQ II — UP3", "edition": "جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6", "source": "https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf", "range": [4, 25], "text": "جدول Senninger UP3 نفسه؛ #4 و#5 والأنصاف #4.5–16.5 من كتالوج Senninger المتري ديسمبر 2026 ص6، وخارج #4–25 تقريبي موسوم"},
  "psi": [
   6,
   20
  ],
  "nozzle": [
   4,
   26
  ],
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://static1.squarespace.com/static/57c8abde03596e6a9ab7cbcb/t/57c93376579fb35c8fbbe34d/1472803717090/LDN-UP3-install-sheet.pdf"
 },
 {
  "id": "senninger.ldn_dynamic_drive",
  "brand": "Senninger",
  "name": "LDN Dynamic Drive (5 models)",
  "system": "senninger_up3",
  "flowBasis": {"kind": "table", "tableId": "senninger_up3", "table": "SENNPAQ II — UP3", "edition": "جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6", "source": "https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf", "range": [4, 25], "text": "جدول Senninger UP3 نفسه؛ #4 و#5 والأنصاف #4.5–16.5 من كتالوج Senninger المتري ديسمبر 2026 ص6، وخارج #4–25 تقريبي موسوم"},
  "psi": [
   10,
   50
  ],
  "nozzle": [
   6,
   26
  ],
  "spacingMaxM": null,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://agriculture.hunterirrigation.com/sites/senninger.hunterindustries.com/files/ldn_dynamic_drive_brochure_en_a4_0.pdf"
 },
 {
  "id": "senninger.ldn_wide_spray_bubbler",
  "brand": "Senninger",
  "name": "LDN Wide Spray Bubbler/Bubble UP3 (LEPA, plate variant)",
  "system": "senninger_up3",
  "flowBasis": {"kind": "table", "tableId": "senninger_up3", "table": "SENNPAQ II — UP3", "edition": "جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6", "source": "https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf", "range": [4, 25], "text": "جدول Senninger UP3 نفسه؛ #4 و#5 والأنصاف #4.5–16.5 من كتالوج Senninger المتري ديسمبر 2026 ص6، وخارج #4–25 تقريبي موسوم"},
  "psi": [
   6,
   10
  ],
  "nozzle": null,
  "spacingMaxM": 1.52,
  "usable": true,
  "status": "manufacturer_published",
  "diameterBasis": null,
  "diameterNull": "لا جدول قطر ابتلال منشور في المصادر المقروءة",
  "source": "https://www.senninger.com/sites/senninger.hunterindustries.com/files/pivot-irrigation-product-overview-a4.pdf"
 }
];
if (typeof module !== 'undefined') module.exports = FAMILIES;
