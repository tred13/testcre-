# دروس الأخطاء

كل بند هنا حدث فعلًا وشوهد نصّه في هذه المساحة. تُقرأ قبل أي تشغيل في كولاب.

## كولاب والبيئة

- `chrome: error while loading shared libraries: libatk-1.0.so.0` — كروم لا يقلع قبل تثبيت مكتبات النظام. `colab/setup.sh` يثبّتها (`libatk`, `libnss3`, `libgbm1`, `libasound2`, …) قبل أي رندر.
- `Blocked import of 'importlib.metadata._adapters' after pip install started.` — لا تُشغّل `pip install` ثم تستورد شيئًا في الخلية نفسها؛ التثبيت يمشي عبر `colab/setup.sh` في عملية منفصلة.
- `torchvision unusable: No module named 'torchvision'` — تورشفجن المكسور يُسقط خطوة الصوت (chatterbox). `setup.sh` يحذفه بدل إصلاحه؛ الصوت لا يحتاجه.
- `npm error could not determine executable to run` — هذا يعني مجلد العمل ليس المستودع (لا `node_modules`). تحقّق من المسار قبل `npx remotion`.
- خلية كولاب بلغة بايثون ترفض `cd` بـ`SyntaxError`؛ أوامر الشل تحتاج `%%bash` في أول الخلية.

## الرندر والأداء

- الكرت يعمل: على T4 مع `RENDER_GL=angle-egl` يسجّل `WebGL: Hardware accelerated`، والقياس 4.3 ث/إطار مقابل 47.3 ث/إطار على المعالج (`swangle`).
- `scripts/render-stills.mjs` يفتح كروم لكل إطار؛ زمنه ليس مقياسًا لسرعة الفيلم، ولا يُقتبس منه معدّل.
- `--concurrency 2` كان أبطأ من `1` على T4 (44.1 ث مقابل 37.9 ث لـ120 إطارًا).

## المظهر

- لا يُحكم على المظهر من الذاكرة. كل ادعاء في هذا المستودع يجب أن يأتي من إطار مرندَر وقياس بالبكسل.
- أرقام الشخصية المرجعية المقيسة في `templates/bridge` (كود `claude-animated-shorts`): رأس بطول/عرض 0.94، ثلاثة أطوال رأس ونصف، ساق 5.8u، قدم 7.5u، حبر 5u، كفّ قرص صغير 6u. أي انحراف عنها يُغيّر الهوية البصرية.

## الرفع

- مساحة العمل قد تخلو من بيانات اعتماد GitHub؛ عندها يُبقى العمل commit محلي ويُنقل إلى `main` من زر Push to GitHub في المحادثة.
