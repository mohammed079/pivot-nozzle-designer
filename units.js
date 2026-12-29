'use strict';
/* ثوابت تحويل الوحدات — تعريف واحد مشترك.
   يتحمّل قبل app.js وspeed.js في المتصفح (sheet/report/speed)،
   فلا يعرّف أيٌّ منهما GPM_TO_M3H من جديد (كان SyntaxError على صفحة الشيت). */
const GALLON_LITERS = 3.785411784; // جالون أمريكي
const GPM_TO_M3H = GALLON_LITERS * 60 / 1000; // 0.22712470752 م³/ساعة لكل GPM
const M3_TO_GALLONS = 1000 / GALLON_LITERS; // 264.172052...
const PSI_TO_BAR = 0.0689476;
if (typeof module !== 'undefined')
  module.exports = { GALLON_LITERS, GPM_TO_M3H, M3_TO_GALLONS, PSI_TO_BAR };
