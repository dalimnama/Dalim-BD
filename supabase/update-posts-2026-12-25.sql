-- ============================================================
-- DalimBD — পোস্ট/স্টোরি/Q&A সাজানো (update-posts-2026-12-25.sql)
-- Supabase Dashboard → SQL Editor → New query → পুরোটা paste → Run
-- একবার চালালেই হবে। বারবার চালালেও ক্ষতি নেই (idempotent)।
-- শুধু seed/sample পোস্ট (id 1-14) বদলাবে — আপনার নিজের আসল
-- পোস্ট/প্রশ্নে হাত পড়বে না (id + পুরনো/নতুন শিরোনাম মিলিয়ে)।
-- ============================================================


update public.posts set category='Technology Updates', title='রাতে ঘুমানোর আগেই অর্ডারগুলো Google Sheet-এ সাজানো পেলাম — আমার n8n অটোমেশনের গল্প', thumb_text='ঘুমালেও কাজ চলে',
  gradient='violet', views=186, base_likes=11, featured=true,
  excerpt='পেজে অর্ডার এলে আগে নিজে Sheet-এ তুলতে হতো। এখন n8n নিজেই সব গুছিয়ে রাখে, আমি শুধু সকালে চেক করি।', body='আসসালামু আলাইকুম সবাইকে। আজ নিজের একটা ছোট্ট অভিজ্ঞতা শেয়ার করি।

আগে পেজে অর্ডার এলে রাতে বসে বসে নাম, ঠিকানা, ফোন নম্বর Google Sheet-এ তুলতে হতো। একদিন ভাবলাম, এই একঘেয়ে কাজটা তো অটোমেশন দিয়ে করানো যায়। n8n দিয়ে একটা ওয়ার্কফ্লো বানালাম — কাস্টমার অর্ডার কনফার্ম করলেই তথ্যগুলো নিজে নিজে Sheet-এ সারি ধরে বসে যায়, আর আমার ফোনে একটা নোটিফিকেশন আসে।

প্রথম সপ্তাহে দুই-একবার ভুল হয়েছে, ঠিকানা আধা উঠেছে। তারপর ফিল্ডগুলো ঠিক করে দিলাম। এখন প্রায় এক মাস ধরে চলছে, রাতে ঘুম থেকে উঠে দেখি সব অর্ডার সাজানো।

যারা অটোমেশন শিখতে চান, আমার পরামর্শ — বড় কিছু দিয়ে শুরু করবেন না। নিজের প্রতিদিনের একটা বিরক্তিকর কাজ বেছে নিন, সেটাই আগে অটোমেট করুন। শেখাও হবে, কাজেও লাগবে। কারো প্রশ্ন থাকলে কমেন্টে জানাবেন।'
where id=1 and member_id=1 and title in ('AI দিয়ে প্রতিদিনের কাজ অটোমেশন করুন — n8n দিয়ে শুরু করার সহজ গাইড', 'রাতে ঘুমানোর আগেই অর্ডারগুলো Google Sheet-এ সাজানো পেলাম — আমার n8n অটোমেশনের গল্প');

update public.posts set category='Android Tips', title='মায়ের ফোনটা এত স্লো ছিল যে কল ধরতেই দেরি হতো — যেভাবে ঠিক করলাম', thumb_text='ফোন আবার ফাস্ট',
  gradient='blue', views=142, base_likes=8, featured=true,
  excerpt='নতুন ফোন কেনার দরকার পড়েনি। কয়েকটা সেটিংস আর অপ্রয়োজনীয় অ্যাপ সরাতেই পুরনো ফোনটা আবার চলনসই হয়ে গেল।', body='মায়ের ফোনটা নিয়ে অনেকদিন ধরে অভিযোগ শুনছিলাম — WhatsApp খুলতে দেরি, কল এলে স্ক্রিন জ্বলতে দেরি। ভাবছিলাম নতুন ফোন কিনতে হবে। তার আগে একটু ঘেঁটে দেখলাম।

প্রথমেই দেখি স্টোরেজ প্রায় ভরা, আর এমন সব অ্যাপ ইন্সটল করা যেগুলো কেউ ব্যবহারই করে না। সেগুলো সরালাম, WhatsApp-এর পুরনো ভিডিওগুলো ব্যাকআপ নিয়ে মুছে দিলাম। তারপর Settings থেকে অ্যানিমেশন স্কেল কমিয়ে দিলাম, আর যেসব অ্যাপ ব্যাকগ্রাউন্ডে চলত সেগুলোর অটো-স্টার্ট বন্ধ করলাম।

ফলাফল? ফোনটা এখন আগের চেয়ে অনেকটাই দ্রুত। মা খুশি, আমিও বাঁচলাম নতুন ফোনের খরচ থেকে।

আপনাদের বাসায়ও পুরনো ফোন থাকলে আগে এই কাজগুলো করে দেখুন। বেশিরভাগ সময় ফোন নষ্ট হয় না, জঞ্জাল জমে স্লো হয়।'
where id=2 and member_id=2 and title in ('ফোন স্লো হয়ে গেছে? এই ৭টি সেটিংস বদলালেই আবার ফাস্ট হবে', 'মায়ের ফোনটা এত স্লো ছিল যে কল ধরতেই দেরি হতো — যেভাবে ঠিক করলাম');

update public.posts set category='Facebook tricks', title='পেজের রিচ হঠাৎ অর্ধেক হয়ে গিয়েছিল — তিন সপ্তাহে যেভাবে ফিরে পেলাম', thumb_text='রিচ ফিরে পেলাম',
  gradient='pink', views=231, base_likes=12, featured=true,
  excerpt='বুস্ট ছাড়াই রিচ ফিরেছে। কাজ করেছে নিয়মিত পোস্ট, কমেন্টের উত্তর আর ভিডিওর প্রথম তিন সেকেন্ড।', body='গত মাসে আমার পেজের রিচ হঠাৎ অর্ধেকে নেমে গিয়েছিল। প্রথমে ভেবেছিলাম অ্যালগরিদম বদলে গেছে, আমার কিছু করার নেই। পরে বসে নিজের পোস্টগুলোই বিশ্লেষণ করলাম।

দেখলাম সমস্যা আমারই — পোস্ট অনিয়মিত, কমেন্টের উত্তর দিতাম দেরি করে, আর ভিডিওর শুরুটা ছিল ধীর। তিনটা জিনিস বদলালাম: প্রতিদিন নির্দিষ্ট সময়ে পোস্ট, কমেন্ট এলে প্রথম ঘণ্টার মধ্যে উত্তর, আর ভিডিওর প্রথম তিন সেকেন্ডেই মূল কথাটা বলে ফেলা।

তিন সপ্তাহ পর রিচ আগের জায়গায় ফিরেছে, কোনো বুস্ট ছাড়াই।

শিক্ষাটা হলো — রিচ কমলে আগে নিজের কনটেন্টের দিকে তাকান। বেশিরভাগ সময় উত্তর ওখানেই থাকে।'
where id=3 and member_id=3 and title in ('Facebook পেজের রিচ কমে গেছে? আসল কারণ আর সমাধান জানুন', 'পেজের রিচ হঠাৎ অর্ধেক হয়ে গিয়েছিল — তিন সপ্তাহে যেভাবে ফিরে পেলাম');

update public.posts set category='Online Earning', title='প্রথম ফ্রিল্যান্সিং অর্ডার পেতে আমার ৪৭ দিন লেগেছিল — যা শিখলাম', thumb_text='প্রথম অর্ডারের গল্প',
  gradient='green', views=167, base_likes=9, featured=true,
  excerpt='প্রতিদিন প্রপোজাল পাঠিয়েও কাজ আসছিল না। বদলটা এসেছিল প্রোফাইল আর নমুনা কাজে মন দেওয়ার পর।', body='অনেকে জিজ্ঞেস করেন, ফ্রিল্যান্সিংয়ে প্রথম অর্ডার পেতে কতদিন লাগে। আমার লেগেছিল ৪৭ দিন।

প্রথম এক মাস শুধু প্রপোজাল পাঠিয়েছি, একটাও উত্তর আসেনি। পরে বুঝলাম, ক্লায়েন্ট আমার প্রোফাইলে গিয়ে দেখার মতো কিছু পাচ্ছে না — নমুনা কাজ নেই, পরিচিতি আধা লেখা। এক সপ্তাহ সময় নিয়ে তিনটা নমুনা কাজ বানালাম, প্রোফাইলটা গুছিয়ে লিখলাম। তারপর থেকে উত্তর আসতে শুরু করল।

প্রথম অর্ডারটা ছিল ছোট, কিন্তু ওই একটা রিভিউই পরের কাজগুলোর দরজা খুলে দিয়েছে।

যারা শুরু করছেন — প্রপোজালের সংখ্যার চেয়ে প্রোফাইলের মান বেশি জরুরি। আর হাল ছাড়বেন না, সবারই সময় লাগে।'
where id=4 and member_id=6 and title in ('মোবাইল দিয়েই ফ্রিল্যান্সিং শুরু — প্রথম ক্লায়েন্ট পাওয়ার রোডম্যাপ', 'প্রথম ফ্রিল্যান্সিং অর্ডার পেতে আমার ৪৭ দিন লেগেছিল — যা শিখলাম');

update public.posts set category='Youtube', title='ভিউ আসছিল না বলে চ্যানেল ছেড়ে দিতে চেয়েছিলাম — তারপর থাম্বনেইল বদলালাম', thumb_text='থাম্বনেইলই আসল',
  gradient='red', views=198, base_likes=10, featured=true,
  excerpt='একই ভিডিও, শুধু থাম্বনেইল আর টাইটেল বদলে ক্লিক বেড়ে গেল। ছোট চ্যানেলের জন্য আমার অভিজ্ঞতা।', body='ছয় মাস ধরে ভিডিও দিচ্ছিলাম, ভিউ দুই অঙ্কেই আটকে ছিল। একসময় মনে হলো, আমার দ্বারা হবে না।

শেষ চেষ্টা হিসেবে পুরনো ভিডিওগুলোর থাম্বনেইল বদলে দিলাম — বড় লেখা, কম শব্দ, মুখের স্পষ্ট ছবি। টাইটেলগুলোও ছোট করলাম, যাতে মোবাইলে পুরোটা দেখা যায়। অবাক কাণ্ড, দুই সপ্তাহের মধ্যে কয়েকটা পুরনো ভিডিওতে ভিউ বাড়তে শুরু করল।

বুঝলাম, ভিডিও ভালো হলেও মানুষ ক্লিক না করলে কেউ দেখবে না। থাম্বনেইল আর টাইটেলই দরজা।

ছোট চ্যানেল যাদের, ভিডিওর পাশাপাশি এই দুটোতে সময় দিন। ফল পাবেন ইনশাআল্লাহ।'
where id=5 and member_id=3 and title in ('YouTube চ্যানেল গ্রো করার ১০টি প্রমাণিত উপায় নতুনদের জন্য', 'ভিউ আসছিল না বলে চ্যানেল ছেড়ে দিতে চেয়েছিলাম — তারপর থাম্বনেইল বদলালাম');

update public.posts set category='Programming', title='কোডিং শিখতে গিয়ে তিনবার হাল ছেড়েছিলাম — চতুর্থবার যেভাবে টিকে গেলাম', thumb_text='হাল ছাড়িনি শেষে',
  gradient='teal', views=121, base_likes=7, featured=true,
  excerpt='টিউটোরিয়াল দেখে মনে হতো সব পারি, নিজে লিখতে গেলেই আটকে যেতাম। ছোট প্রজেক্ট বানানোই আমাকে বাঁচিয়েছে।', body='সত্যি বলতে প্রোগ্রামিং শিখতে গিয়ে আমি তিনবার হাল ছেড়েছি। টিউটোরিয়াল দেখলে মনে হতো সব বুঝেছি, কিন্তু নিজে কোড লিখতে বসলেই মাথা ফাঁকা।

চতুর্থবার নিয়ম বদলালাম — প্রতিদিন মাত্র এক ঘণ্টা, কিন্তু নিজে কিছু বানাব। প্রথমে ক্যালকুলেটর, তারপর ছোট্ট একটা টু-ডু অ্যাপ, তারপর নিজের খরচের হিসাব রাখার পেজ। ভুল হতো, খুঁজে বের করতাম, আবার চেষ্টা করতাম।

তিন মাস পর টের পেলাম, এখন নতুন জিনিস শিখতে ভয় লাগে না।

যারা শিখছেন, টিউটোরিয়ালের পেছনে না ছুটে ছোট ছোট জিনিস বানান। ওটাই আসল শেখা।'
where id=6 and member_id=4 and title in ('প্রোগ্রামিং শেখা শুরু করবেন কীভাবে? বাংলাদেশি শিক্ষার্থীদের জন্য গাইড', 'কোডিং শিখতে গিয়ে তিনবার হাল ছেড়েছিলাম — চতুর্থবার যেভাবে টিকে গেলাম');

update public.posts set category='Internet Offers', title='মাসে ৫০০ টাকার নিচে ইন্টারনেট — আমি যেভাবে খরচ কমালাম', thumb_text='খরচ কমল অর্ধেক',
  gradient='orange', views=154, base_likes=6, featured=false,
  excerpt='আগে যখন-তখন প্যাক কিনতাম। এখন মাসের শুরুতে হিসাব করে কিনি, আর বাসায় ওয়াইফাই শেয়ার করি।', body='আগে আমার মোবাইল ইন্টারনেটে মাসে প্রায় ৯০০ টাকা যেত। যখন ডেটা শেষ, তখনই ছোট প্যাক কিনতাম — ওই ছোট প্যাকগুলোই সবচেয়ে দামি পড়ে।

এখন মাসের শুরুতে একটা বড় প্যাক কিনি, যেটার মেয়াদ পুরো মাস। বাসায় থাকলে ওয়াইফাই ব্যবহার করি, আর ভিডিও ডাউনলোডের কাজগুলো ওয়াইফাইতেই সেরে ফেলি। অ্যাপ আপডেটও শুধু ওয়াইফাইতে।

এতে মাসের খরচ নেমে এসেছে ৫০০ টাকার নিচে, ডেটাও শেষ হয় না মাঝপথে।

আপনারাও এক মাস হিসাব করে দেখুন, কোথায় ডেটা যাচ্ছে। ছোট্ট অভ্যাস বদলেই অনেকটা বাঁচে।'
where id=7 and member_id=5 and title in ('সব অপারেটরের সেরা ইন্টারনেট অফার একসাথে — কোনটা আপনার জন্য ভালো?', 'মাসে ৫০০ টাকার নিচে ইন্টারনেট — আমি যেভাবে খরচ কমালাম');

update public.posts set category='Android Custom Rom', title='কাস্টম রম দিয়ে পুরনো ফোনে নতুন প্রাণ — তবে সাবধানতা জরুরি', thumb_text='পুরনো ফোন, নতুন রূপ',
  gradient='indigo', views=98, base_likes=5, featured=false,
  excerpt='আপডেট বন্ধ হয়ে যাওয়া ফোনে কাস্টম রম দিয়ে আবার স্মুথ অভিজ্ঞতা পেলাম। কিন্তু ঝুঁকিগুলো জেনে নেওয়া উচিত।', body='আমার পুরনো ফোনটায় দুই বছর ধরে কোনো আপডেট আসে না। ফেলে না দিয়ে কাস্টম রম দিয়ে দেখলাম কেমন চলে।

ফলাফল ভালো — ফোনটা আগের চেয়ে হালকা আর দ্রুত মনে হচ্ছে, নতুন অ্যান্ড্রয়েডের ফিচারও পেলাম। তবে সত্যি কথা হলো, কাজটা ঝুঁকির। ভুল হলে ফোন ব্রিক হতে পারে, ব্যাংকিং অ্যাপও অনেক রমে চলতে চায় না।

তাই আমার পরামর্শ: প্রধান ফোনে নয়, পুরনো অতিরিক্ত ফোন থাকলে সেটায় চেষ্টা করুন। আগে পুরো ব্যাকআপ নিন, আর নিজের মডেলের জন্য ঠিকঠাক গাইড পড়ে নিন।

কারো অভিজ্ঞতা থাকলে শেয়ার করুন, কোন রম ব্যবহার করছেন?'
where id=8 and member_id=2 and title in ('কাস্টম রম কী, কেন ব্যবহার করবেন — নতুনদের সম্পূর্ণ ধারণা', 'কাস্টম রম দিয়ে পুরনো ফোনে নতুন প্রাণ — তবে সাবধানতা জরুরি');

update public.posts set category='Tools', title='ছাত্রজীবনে যে ফ্রি টুলগুলো সত্যিই কাজে লেগেছে', thumb_text='পড়াশোনার সঙ্গী',
  gradient='cyan', views=87, base_likes=4, featured=false,
  excerpt='সব টুল লাগে না। নোট, পিডিএফ আর মনোযোগ — এই তিন কাজের জন্য আমার ব্যবহার করা ফ্রি টুলগুলো।', body='ছাত্রদের জন্য টুলের তালিকা অনেক বড়, কিন্তু সত্যি কাজে লাগে হাতে গোনা কয়েকটা। আমার ব্যবহার করা তিনটা বলি।

নোটের জন্য আমি সাধারণ নোট অ্যাপই ব্যবহার করি, তবে ক্লাসের ছবি তুলে সাজিয়ে রাখি যাতে পরীক্ষার আগে খুঁজে পাই। পিডিএফের কাজে অনলাইন টুল দিয়ে মার্জ আর কমপ্রেস করি — অ্যাসাইনমেন্ট জমা দেওয়ার সময় খুব কাজে লাগে। আর পড়ার সময় ফোনের ফোকাস মোড চালু রাখি, নোটিফিকেশন বন্ধ থাকলে মনোযোগ থাকে।

দামি সফটওয়্যার কেনার আগে ফ্রি বিকল্পগুলো ভালো করে ব্যবহার করে দেখুন। বেশিরভাগ কাজ ওতেই হয়ে যায়।

আপনারা কোন টুল ছাড়া চলতে পারেন না? কমেন্টে জানান।'
where id=9 and member_id=4 and title in ('ছাত্রদের জন্য ১৫টি ফ্রি টুল — পড়াশোনা হবে অনেক সহজ', 'ছাত্রজীবনে যে ফ্রি টুলগুলো সত্যিই কাজে লেগেছে');

update public.posts set category='Blogger', title='নিজের ব্লগ খুললাম এক সন্ধ্যায় — খরচ শূন্য, শেখা অনেক', thumb_text='আমার ব্লগের শুরু',
  gradient='amber', views=76, base_likes=3, featured=false,
  excerpt='ডোমেইন-হোস্টিং ছাড়াই শুরু করা যায়। আগে লেখার অভ্যাস, পরে বিনিয়োগ — আমার যাত্রাটা এমনই ছিল।', body='অনেকদিন ধরে ভাবছিলাম নিজের একটা ব্লগ থাকবে। খরচের কথা ভেবে পিছিয়ে যাচ্ছিলাম। পরে জানলাম, ফ্রিতেই শুরু করা যায়।

এক সন্ধ্যায় বসে ব্লগটা খুললাম, প্রথম লেখা দিলাম নিজের শেখার অভিজ্ঞতা নিয়ে। পাঠক প্রথমে ছিল হাতে গোনা, কিন্তু লিখতে লিখতে বুঝলাম কোন বিষয়ে মানুষ আগ্রহী।

এখনো বড় কিছু হয়নি, তবে নিজের একটা জায়গা থাকার আনন্দটাই আলাদা। পরে পাঠক বাড়লে নিজের ডোমেইন নেব।

যারা শুরু করতে চান, নিখুঁত হওয়ার অপেক্ষা করবেন না। আজই প্রথম লেখাটা দিয়ে দিন।'
where id=10 and member_id=6 and title in ('ফ্রিতে নিজের ব্লগ ওয়েবসাইট বানান — ধাপে ধাপে সম্পূর্ণ টিউটোরিয়াল', 'নিজের ব্লগ খুললাম এক সন্ধ্যায় — খরচ শূন্য, শেখা অনেক');

update public.posts set category='Apps review', title='এক মাস ধরে ব্যবহার করে বলছি — এই অ্যাপগুলো সত্যিই কাজের', thumb_text='এক মাসের রিভিউ',
  gradient='purple', views=112, base_likes=6, featured=false,
  excerpt='ডাউনলোড করে ভুলে যাওয়া অ্যাপ নয়। প্রতিদিন ব্যবহার করি এমন কয়েকটা অ্যাপের সৎ রিভিউ।', body='ফোনে অ্যাপ জমাতে জমাতে একসময় দেখলাম, ব্যবহার করি মাত্র কয়েকটা। গত এক মাসে যেগুলো প্রতিদিন কাজে লেগেছে সেগুলোর কথাই বলি।

খরচের হিসাব রাখার অ্যাপটা আমার সবচেয়ে বড় উপকার করেছে — মাস শেষে বুঝতে পারি টাকা কোথায় গেল। স্ক্যানার অ্যাপ দিয়ে কাগজপত্রের ছবি তুলে পিডিএফ বানাই, অফিসের কাজে লাগে। আর ঘুমের আগে নীল আলো কমানোর অ্যাপটা চোখের জন্য ভালো লেগেছে।

সব অ্যাপ সবার জন্য নয়। নিজের দরকার বুঝে রাখুন, বাকিগুলো মুছে ফেলুন — ফোনও হালকা থাকবে।'
where id=11 and member_id=5 and title in ('এই ৫টি অ্যাপ আপনার ফোনে থাকা উচিত — রিভিউসহ বিস্তারিত', 'এক মাস ধরে ব্যবহার করে বলছি — এই অ্যাপগুলো সত্যিই কাজের');

update public.posts set category='Guidelines', title='DalimBD-তে পোস্ট করার আগে এই কয়টা কথা মনে রাখুন', thumb_text='কমিউনিটির নিয়ম',
  gradient='slate', views=264, base_likes=12, featured=false,
  excerpt='ভালো পোস্ট মানে নিজের অভিজ্ঞতা, পরিষ্কার ভাষা আর অন্যের উপকার। ছোট্ট কিছু নিয়ম সবার জন্য।', body='আসসালামু আলাইকুম। DalimBD আমাদের সবার জায়গা। জায়গাটা সুন্দর রাখতে কয়েকটা সহজ নিয়ম মনে রাখলেই হবে।

নিজের অভিজ্ঞতা থেকে লিখুন — কপি করা লেখা বা অন্যের ছবি নিজের বলে চালাবেন না। শিরোনাম পরিষ্কার রাখুন, যাতে পড়ে বোঝা যায় পোস্টে কী আছে। কাউকে ছোট করে কথা বলবেন না, মতের অমিল হলে ভদ্রভাবে বলুন।

স্প্যাম, ভুয়া অফার বা প্রতারণামূলক লিংক দিলে পোস্ট মুছে দেওয়া হবে। নতুন সদস্যদের পোস্ট অনুমোদনের পর প্রকাশিত হয়, একটু ধৈর্য রাখবেন।

ভালো পোস্ট করুন, অন্যকে সাহায্য করুন — এই কমিউনিটি আমাদের সবার। ধন্যবাদ।'
where id=12 and member_id=1 and title in ('কমিউনিটির নিয়মকানুন — ভালো পোস্ট করার আগে যা জানা জরুরি', 'DalimBD-তে পোস্ট করার আগে এই কয়টা কথা মনে রাখুন');

update public.posts set category='LifeStyle', title='ভোরে ওঠার অভ্যাসটা আমার কাজের দিন বদলে দিয়েছে', thumb_text='ভোরের এক ঘণ্টা',
  gradient='rose', views=69, base_likes=4, featured=false,
  excerpt='আগে রাত জেগে কাজ করতাম, সারাদিন ঝিমাতাম। এখন ভোরের শান্ত এক ঘণ্টাই আমার সবচেয়ে কাজের সময়।', body='আমি ছিলাম রাত জাগা মানুষ। কাজ শেষ করে ঘুমাতে ঘুমাতে রাত দুইটা, সকালে উঠতে দেরি, সারাদিন শরীর ভার।

এক মাস আগে জোর করে অভ্যাস বদলালাম — রাত এগারোটার মধ্যে ঘুম, ভোরে উঠে এক ঘণ্টা নিজের জন্য। হাঁটা, চা, আর দিনের কাজের পরিকল্পনা। প্রথম সপ্তাহ কষ্ট হয়েছে, তারপর থেকে শরীর নিজেই অভ্যস্ত হয়ে গেছে।

এখন দিনের কাজ আগের চেয়ে গোছানো, মেজাজও ভালো থাকে।

সবার রুটিন এক হবে না, তবে ঘুমের সময়টা ঠিক রাখলে অনেক কিছুই সহজ হয়ে যায়।'
where id=13 and member_id=3 and title in ('প্রতিদিন সকালে ৩০ মিনিটের রুটিন যেভাবে আপনার দিন বদলে দেবে', 'ভোরে ওঠার অভ্যাসটা আমার কাজের দিন বদলে দিয়েছে');

update public.posts set category='Technology Updates', title='AI বিপ্লব নিয়ে এত কথা — আমাদের মতো সাধারণ মানুষের জন্য আসল মানে কী?', thumb_text='AI যুগে আমরা',
  gradient='violet', views=243, base_likes=12, featured=true,
  excerpt='AI চাকরি খেয়ে ফেলবে, নাকি নতুন সুযোগ আনবে? মাঠে কাজ করতে গিয়ে যা দেখছি, সেটাই লিখলাম।', body='চারদিকে শুধু AI-এর কথা। কেউ বলছে চাকরি শেষ, কেউ বলছে সোনার সুযোগ। মাঝখানে আমরা সাধারণ মানুষ, বুঝতে পারছি না কোনটা সত্যি।

নিজে অটোমেশনের কাজ করতে গিয়ে যা দেখছি — AI মানুষের জায়গা নিচ্ছে না, নিচ্ছে একঘেয়ে কাজগুলোর জায়গা। যে দোকানদার আগে রাত জেগে হিসাব মেলাতেন, এখন সিস্টেম সেটা করে দেয়, তিনি সময় পান কাস্টমারের দিকে মন দিতে।

ভয় পাওয়ার বদলে শেখাটাই বুদ্ধিমানের কাজ। পুরো AI বিশেষজ্ঞ হতে হবে না — নিজের কাজে AI কীভাবে লাগানো যায়, সেটুকু জানলেই এগিয়ে থাকা যায়।

আপনারা কী ভাবছেন? AI নিয়ে আপনার সবচেয়ে বড় চিন্তা বা আশা কোনটা? কমেন্টে জানান, আলোচনা হোক।'
where id=14 and member_id=1 and title in ('Windows PC স্লো? স্টার্টআপ অ্যাপ বন্ধ করে গতি বাড়ান সহজে', 'AI বিপ্লব নিয়ে এত কথা — আমাদের মতো সাধারণ মানুষের জন্য আসল মানে কী?');


-- কমেন্ট (seed কমেন্ট সাজানো + নতুন কয়েকটা)

insert into public.comments (id, post_id, author_name, body, created_at)
values (1, 1, 'রাকিব হাসান', 'ভাই, Sheet-এ অর্ডার তোলার কাজটা আমিও হাতে করি। ওয়ার্কফ্লোটা বানাতে কতক্ষণ লেগেছিল?', now() - interval '2 hours')
on conflict (id) do update set post_id=excluded.post_id, author_name=excluded.author_name, body=excluded.body
where public.comments.author_name in ('রাকিব হাসান','নুসরাত জাহান','মেহেদী হাসান','সাকিব রহমান','তানজিলা আক্তার');

insert into public.comments (id, post_id, author_name, body, created_at)
values (2, 1, 'নুসরাত জাহান', 'শেষের পরামর্শটা সবচেয়ে কাজের — ছোট কাজ দিয়ে শুরু করা। ধন্যবাদ ভাই।', now() - interval '1 hours')
on conflict (id) do update set post_id=excluded.post_id, author_name=excluded.author_name, body=excluded.body
where public.comments.author_name in ('রাকিব হাসান','নুসরাত জাহান','মেহেদী হাসান','সাকিব রহমান','তানজিলা আক্তার');

insert into public.comments (id, post_id, author_name, body, created_at)
values (3, 14, 'সাকিব রহমান', 'একমত। ভয় না পেয়ে শেখাটাই আসল। আমি এখন প্রতিদিন একটু করে AI টুল ব্যবহার শিখছি।', now() - interval '3 hours')
on conflict (id) do update set post_id=excluded.post_id, author_name=excluded.author_name, body=excluded.body
where public.comments.author_name in ('রাকিব হাসান','নুসরাত জাহান','মেহেদী হাসান','সাকিব রহমান','তানজিলা আক্তার');

insert into public.comments (id, post_id, author_name, body, created_at)
values (4, 14, 'তানজিলা আক্তার', 'পেজের মেসেজের উত্তর দিতে AI সাহায্য নিচ্ছি, সময় অনেক বাঁচে। তবে নিজে চেক করে পাঠাই।', now() - interval '2 hours')
on conflict (id) do update set post_id=excluded.post_id, author_name=excluded.author_name, body=excluded.body
where public.comments.author_name in ('রাকিব হাসান','নুসরাত জাহান','মেহেদী হাসান','সাকিব রহমান','তানজিলা আক্তার');

insert into public.comments (id, post_id, author_name, body, created_at)
values (5, 3, 'মেহেদী হাসান', 'কমেন্টের উত্তর তাড়াতাড়ি দেওয়ার টিপসটা আমার পেজেও কাজ করেছে।', now() - interval '5 hours')
on conflict (id) do update set post_id=excluded.post_id, author_name=excluded.author_name, body=excluded.body
where public.comments.author_name in ('রাকিব হাসান','নুসরাত জাহান','মেহেদী হাসান','সাকিব রহমান','তানজিলা আক্তার');

insert into public.comments (id, post_id, author_name, body, created_at)
values (6, 2, 'সাকিব রহমান', 'মায়ের ফোনের গল্পটা পড়ে নিজের বাসার কথা মনে পড়ল। আজই পরিষ্কার করে দেব।', now() - interval '4 hours')
on conflict (id) do update set post_id=excluded.post_id, author_name=excluded.author_name, body=excluded.body
where public.comments.author_name in ('রাকিব হাসান','নুসরাত জাহান','মেহেদী হাসান','সাকিব রহমান','তানজিলা আক্তার');

insert into public.comments (id, post_id, author_name, body, created_at)
values (7, 5, 'রাকিব হাসান', 'থাম্বনেইলে বড় লেখা — এটা আমিও টের পেয়েছি। ভালো পোস্ট।', now() - interval '9 hours')
on conflict (id) do update set post_id=excluded.post_id, author_name=excluded.author_name, body=excluded.body
where public.comments.author_name in ('রাকিব হাসান','নুসরাত জাহান','মেহেদী হাসান','সাকিব রহমান','তানজিলা আক্তার');

insert into public.comments (id, post_id, author_name, body, created_at)
values (8, 6, 'নুসরাত জাহান', 'তিনবার হাল ছাড়ার কথাটা সৎভাবে বলেছেন, ভালো লাগল। আমিও ছোট প্রজেক্ট দিয়ে শুরু করব।', now() - interval '12 hours')
on conflict (id) do update set post_id=excluded.post_id, author_name=excluded.author_name, body=excluded.body
where public.comments.author_name in ('রাকিব হাসান','নুসরাত জাহান','মেহেদী হাসান','সাকিব রহমান','তানজিলা আক্তার');

insert into public.comments (id, post_id, author_name, body, created_at)
values (9, 12, 'তানজিলা আক্তার', 'নতুন সবার এই পোস্টটা পড়া উচিত। গুছিয়ে লেখা।', now() - interval '30 hours')
on conflict (id) do update set post_id=excluded.post_id, author_name=excluded.author_name, body=excluded.body
where public.comments.author_name in ('রাকিব হাসান','নুসরাত জাহান','মেহেদী হাসান','সাকিব রহমান','তানজিলা আক্তার');

insert into public.comments (id, post_id, author_name, body, created_at)
values (10, 4, 'মেহেদী হাসান', '৪৭ দিনের ধৈর্যটাই আসল শিক্ষা। অনেকেই দুই সপ্তাহে হাল ছেড়ে দেয়।', now() - interval '8 hours')
on conflict (id) do update set post_id=excluded.post_id, author_name=excluded.author_name, body=excluded.body
where public.comments.author_name in ('রাকিব হাসান','নুসরাত জাহান','মেহেদী হাসান','সাকিব রহমান','তানজিলা আক্তার');


-- প্রশ্ন-উত্তর (Q&A)

update public.questions set title='নিজের ওয়েবসাইটের জন্য হোস্টিং কিনতে গিয়ে কোনটা আগে দেখব — দাম নাকি সাপোর্ট?', category='General Discussion', base_votes=3, views=41
where id=1 and member_id=4;

update public.questions set title='ফোনের স্টোরেজ ভরে গেছে, WhatsApp-এর ছবি-ভিডিও না হারিয়ে জায়গা খালি করব কীভাবে?', category='Tips & Tricks', base_votes=2, views=37
where id=2 and member_id=5;

update public.questions set title='ফ্রিল্যান্সিং শুরু করতে চাই, কিন্তু কোন স্কিলটা শিখলে তাড়াতাড়ি কাজ পাওয়া যাবে?', category='General Discussion', base_votes=5, views=88
where id=3 and member_id=6;

update public.questions set title='রাতে চার্জে দিয়ে ঘুমালে ব্যাটারির ক্ষতি হয় কি? অনেক কথা শুনি, আসলটা কী?', category='Tips & Tricks', base_votes=4, views=64
where id=4 and member_id=2;

update public.questions set title='পেজে ভিডিও দিলে ভিউ আসে, কিন্তু ছবির পোস্টে রিচ কম — কেন এমন হয়?', category='General Discussion', base_votes=2, views=45
where id=5 and member_id=3;

update public.questions set title='n8n শিখতে চাই একদম শুরু থেকে। কোডিং না জানলেও কি পারা যাবে?', category='Programming', base_votes=6, views=97
where id=6 and member_id=4;

insert into public.answers (id, question_id, author_name, body, created_at)
values (1, 1, 'Dalim Chandra Nama', 'সাপোর্ট আর আপটাইম আগে দেখুন। সাইট ডাউন হলে সস্তা হোস্টিংয়ের লাভ থাকে না। ব্যাকআপ সুবিধা আছে কিনা সেটাও জিজ্ঞেস করে নেবেন।', now() - interval '5 hours')
on conflict (id) do update set question_id=excluded.question_id, author_name=excluded.author_name, body=excluded.body;

insert into public.answers (id, question_id, author_name, body, created_at)
values (2, 6, 'রাকিব হাসান', 'পারা যাবে। n8n-এর বেশিরভাগ কাজ ড্র্যাগ-ড্রপ দিয়েই হয়। ছোট একটা ওয়ার্কফ্লো বানিয়ে শুরু করুন, যেমন ফর্মের তথ্য Sheet-এ পাঠানো। আটকালে এখানে প্রশ্ন করুন।', now() - interval '50 hours')
on conflict (id) do update set question_id=excluded.question_id, author_name=excluded.author_name, body=excluded.body;

insert into public.answers (id, question_id, author_name, body, created_at)
values (3, 3, 'তানজিলা আক্তার', 'আগে একটা স্কিল ঠিক করে তিন মাস মন দিয়ে শিখুন। সব একসাথে শিখতে গেলে কোনোটাই হয় না। নমুনা কাজ বানিয়ে তারপর প্রোফাইল খুলুন।', now() - interval '18 hours')
on conflict (id) do update set question_id=excluded.question_id, author_name=excluded.author_name, body=excluded.body;

insert into public.answers (id, question_id, author_name, body, created_at)
values (4, 2, 'মেহেদী হাসান', 'আধুনিক ফোনে চার্জ পূর্ণ হলে নিজে থেকেই চার্জ নেওয়া কমিয়ে দেয়, তাই বড় ক্ষতি হয় না। তবে ফোন গরম হলে কভার খুলে রাখা ভালো।', now() - interval '30 hours')
on conflict (id) do update set question_id=excluded.question_id, author_name=excluded.author_name, body=excluded.body;

insert into public.answers (id, question_id, author_name, body, created_at)
values (5, 5, 'সাকিব রহমান', 'ভিডিওতে মানুষ বেশি সময় থাকে বলে প্ল্যাটফর্ম সেটা বেশি মানুষকে দেখায়। ছবির পোস্টে প্রশ্ন রাখুন যাতে কমেন্ট আসে, রিচ বাড়বে।', now() - interval '40 hours')
on conflict (id) do update set question_id=excluded.question_id, author_name=excluded.author_name, body=excluded.body;


-- স্টোরি (লেখা নতুন + সময় এখনকার, যাতে ২৪ ঘণ্টার মধ্যে দেখা যায়)

update public.stories set text='আজ রাতে নতুন অটোমেশন ওয়ার্কফ্লো টেস্ট করছি 🤖', gradient='violet',
  created_at=now() - interval '1 hours'
where id=1 and member_id=1 and user_id is null;

update public.stories set text='পুরনো ফোনটা আবার ফাস্ট হয়ে গেছে!', gradient='blue',
  created_at=now() - interval '2 hours'
where id=2 and member_id=2 and user_id is null;

update public.stories set text='আজকের ভিডিওর থাম্বনেইল বানানো শেষ', gradient='pink',
  created_at=now() - interval '3 hours'
where id=3 and member_id=3 and user_id is null;

update public.stories set text='নিজের বানানো অ্যাপটা আজ প্রথম চলল', gradient='teal',
  created_at=now() - interval '4 hours'
where id=4 and member_id=4 and user_id is null;

update public.stories set text='মাসের ইন্টারনেট খরচ এবার অর্ধেক', gradient='orange',
  created_at=now() - interval '6 hours'
where id=5 and member_id=5 and user_id is null;

update public.stories set text='প্রথম অর্ডারের গল্পটা পোস্ট করলাম', gradient='green',
  created_at=now() - interval '8 hours'
where id=6 and member_id=6 and user_id is null;


-- seed সদস্যদের পয়েন্ট realistic করা

update public.members set points=420 where id=1 and user_id is null;

update public.members set points=315 where id=2 and user_id is null;

update public.members set points=288 where id=3 and user_id is null;

update public.members set points=176 where id=4 and user_id is null;

update public.members set points=149 where id=5 and user_id is null;

update public.members set points=132 where id=6 and user_id is null;


-- শেষ! এখন dalim-bd.vercel.app refresh করলেই সাজানো পোস্ট দেখবেন।
