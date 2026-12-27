import { clock } from '../shared/clock.ts';
import { PLACES } from '../shared/places.ts';
import { LIMITS, type Limit } from '../shared/subscription.ts';
import { date, inWords, kg, type Text } from './text.ts';

/** Keeps a Latin name in one piece inside a right-to-left sentence. */
const q = (s: string | number) => `\u2068${s}\u2069`;

const plural = new Intl.PluralRules('ar');
/** Arabic counts: one, two, 3 to 10, 11 to 99, and round hundreds each take their own form. */
function count(n: number, one: string, two: string, few: string, many: string, other: string) {
  const form = plural.select(n);
  if (form === 'one') return one;
  if (form === 'two') return two;
  return `${n} ${form === 'few' ? few : form === 'many' ? many : other}`;
}
const orders = (ids: number[]) =>
  ids.length === 1
    ? `الطلب ${ids[0]}`
    : count(ids.length, 'طلب واحد', 'طلبان', 'طلبات', 'طلبًا', 'طلب');
const minutes = (n: number) => count(n, 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة', 'دقيقة');
const hoursAr = (n: number) =>
  n < 60 ? minutes(n) : `${Math.floor(n / 60)} س${n % 60 ? ` ${n % 60} د` : ''}`;

const LIMIT: Record<Limit, (n: number) => string> = {
  people: (n) => count(n, 'موظف واحد', 'موظفان', 'موظفين', 'موظفًا', 'موظف'),
  vehicles: (n) => count(n, 'مركبة واحدة', 'مركبتان', 'مركبات', 'مركبة', 'مركبة'),
  orders: (n) => `${count(n, 'طلب واحد', 'طلبان', 'طلبات', 'طلبًا', 'طلب')} شهريًا`,
};

export const ar: Text = {
  language: 'العربية',
  locale: 'ar-AE-u-nu-latn',
  join: (a, b) => `${a}، ${b}`,
  place: (name) => PLACES[name]?.ar ?? q(name),

  stage: {
    waiting: 'بالانتظار',
    assigned: 'مُسند',
    moving: 'في الطريق',
    delivered: 'تم التسليم',
    held: 'موقوف',
    cancelled: 'ملغى',
  },

  reason: {
    nobody_home: 'لا أحد هناك',
    wrong_address: 'العنوان خاطئ',
    refused: 'رفضه العميل',
    damaged: 'البضاعة متضررة',
    no_access: 'تعذّر الوصول إلى الباب',
  },
  hold: (hold) => inWords(ar.reason)(hold),

  issue(i) {
    switch (i.is) {
      case 'gone':
        return `الطلب ${i.id} لم يعد موجودًا`;
      case 'held':
        return `الطلب ${i.id} موقوف. ${q(ar.hold(i.hold))}`;
      case 'started':
        return `الطلب ${i.id} ${i.stage === 'moving' ? 'في الطريق بالفعل' : 'تم تسليمه بالفعل'}`;
      case 'past':
        return `الساعة ${clock(i.start)} قد مضت`;
      case 'no_vehicle':
        return `لا توجد مركبة لدى ${q(i.driver)}. أسند إليه مركبة في صفحة الأسطول`;
      case 'off':
        return `${q(i.driver)} في إجازة هذا اليوم`;
      case 'hours':
        return `دوام ${q(i.driver)} من ${clock(i.from)} إلى ${clock(i.to)}`;
      case 'heavy':
        return `ستزيد حمولة ${q(i.vehicle)} عن الحد بمقدار ${kg(i.kg)} كغ`;
      case 'overlap':
        return `لدى ${q(i.driver)} محطة أخرى في هذا الوقت`;
      case 'drive':
        return `الطريق من ${ar.place(i.from)} إلى ${ar.place(i.to)} يستغرق ${minutes(i.drive)}، والمتاح ${minutes(i.free)} فقط`;
      case 'window':
        return `يتوقع ${q(i.customer)} التسليم بين ${clock(i.from)} و${clock(i.to)}`;
      case 'other_day':
        return `الطلب ${i.id} من يوم سابق. افتحه واختر يومًا جديدًا أولًا`;
      case 'full':
        return 'لا يوجد وقت متاح';
      case 'mixed':
        return 'حدّد محطات سائق واحد لتحريكها معًا';
    }
  },

  board: {
    title: 'لوحة التوزيع',
    plan: 'الخطة',
    day: 'اليوم المعروض',
    demo: (t) => `ساعة تجريبية، ${clock(t)}`,
    noVehicle: 'لا توجد مركبة بعد',
    off: 'إجازة',
    waiting: 'بانتظار سائق',
    waitingList: 'الطلبات المنتظرة',
    noneWaiting: 'لكل طلب سائق. تظهر الطلبات الجديدة هنا عند تأكيدها.',
    by: (t) => `حتى ${clock(t)}`,
    kg: (customer, n) => `${q(customer)}، ${kg(n)} كغ`,
    showOnly: 'عرض فقط',
    undo: 'تراجع',
    moveOrders: (n) =>
      n > 1 ? `نقل ${count(n, '', 'طلبين', 'طلبات', 'طلبًا', 'طلب')}` : 'نقل الطلب',
    moreHours: 'عرض ساعات أكثر',
    fewerHours: 'عرض ساعات أقل',
    find: 'البحث عن طلب',
    findHint: 'طلب أو عميل أو مدينة',
    timeShown: 'الوقت المعروض على الخريطة',
    timeHelp: 'اسحب لرؤية ما سيأتي، وانقر مرتين للعودة إلى الآن',
    free: (vehicle, n) => `${q(vehicle)}، متاح ${kg(n)} كغ`,
    noFit: 'لا يتسع',
    freeAt: (t) => `متاح ${clock(t)}`,
    order: (id, customer, town, stage, start) =>
      `الطلب ${id}، ${q(customer)}، ${ar.place(town)}، ${stage}${start === null ? '' : `، ${clock(start)}`}`,
    undone: 'تم التراجع عن آخر تغيير',
    notMoved: (why) => `لم يتم النقل. ${why}.`,
    notChanged: (why) => `لم يتم التغيير. ${why}.`,
    assigned: (ids, driver, t, warnings) =>
      `أُسند ${orders(ids)} إلى ${q(driver)}، الساعة ${clock(t)}.${warnings.map((w) => ` ${w}.`).join('')}`,
    takes: (id, n) => `مدة التوقف للطلب ${id} أصبحت ${minutes(n)}`,
    toWaiting: (ids) => `أُعيد ${orders(ids)} إلى الانتظار`,
    released: (id) => `أُلغي إيقاف الطلب ${id}`,
    stays: (id, stage) => `الطلب ${id} ${ar.stage[stage]} ويبقى في مكانه.`,
    expected: (a, b) => `متوقع بين ${clock(a)} و${clock(b)}`,
    drive: (n, from) => `${minutes(n)} بالسيارة من ${ar.place(from)}`,
    cannotMove: 'لا يمكن نقله',
  },

  map: {
    title: 'الخريطة',
    height: 'ارتفاع الخريطة',
    at: (t) => `على الطريق الساعة ${clock(t)}`,
    vehicles: (t) => `المركبات الساعة ${clock(t)}`,
    play: 'تشغيل اليوم',
    pause: 'إيقاف مؤقت',
    now: 'العودة إلى الآن',
    starts: (t) => `يبدأ الساعة ${clock(t)}`,
    driving: (to, t) => `في الطريق إلى ${ar.place(to)}، يصل ${clock(t)}`,
    unloading: (place, t) => `يفرّغ في ${ar.place(place)} حتى ${clock(t)}`,
    done: (place) => `متاح، آخر محطة ${ar.place(place)}`,
    depot: (t) => `في المستودع حتى ${clock(t)}`,
    idle: (place, t) => `ينتظر في ${ar.place(place)} حتى ${clock(t)}`,
  },

  menu: {
    label: 'أوامر الطلب',
    open: 'فتح الطلب',
    assign: 'إسناد إلى',
    drivers: 'السائقون',
    earlier: 'قبل 15 دقيقة',
    later: 'بعد 15 دقيقة',
    waiting: 'إعادة إلى الانتظار',
    release: 'إلغاء الإيقاف',
  },

  panel: {
    label: (id) => `الطلب ${id}`,
    close: 'إغلاق',
    order: 'الطلب',
    to: 'التسليم إلى',
    goods: 'البضاعة',
    expects: 'العميل يتوقع',
    span: (a, b) => `بين ${clock(a)} و${clock(b)}`,
    driver: 'السائق',
    nobody: 'لا أحد بعد',
    arrives: 'الوصول',
    driverFirst: 'اختر سائقًا أولًا',
    door: 'مدة التوقف',
    minutes,
    whole: 'العنوان والهاتف والسجل',
  },

  role: {
    super_admin: 'مدير المنصة',
    company_admin: 'مدير الشركة',
    operations_manager: 'مدير العمليات',
    dispatcher: 'منسّق التوزيع',
    warehouse_manager: 'مدير المستودع',
    driver: 'سائق',
    customer: 'عميل',
  },

  plan: { trial: 'تجريبي', standard: 'أساسي', premium: 'متقدم' },

  problem: {
    signed_out: 'انتهت جلستك. سجّل الدخول من جديد للمتابعة.',
    closed: 'هذا الحساب مغلق. اطلب من المسؤول إعادة فتحه.',
    forbidden: 'دورك لا يسمح بذلك.',
    invalid: 'بعض البيانات ناقصة أو غير صحيحة. راجع النموذج وحاول مجددًا.',
    not_found: 'لم يعد هذا العنصر موجودًا. أعد تحميل الصفحة لعرض القائمة الحالية.',
    email_taken: 'هذا البريد مستخدم في حساب آخر.',
    yourself: 'لا يمكنك تغيير دورك أو إغلاق حسابك بنفسك.',
    changed: 'غيّر شخص آخر هذا للتو. راجعه مجددًا قبل المتابعة.',
    taken: 'يوجد شيء على هذا الرف.',
    full: 'لا مكان للمزيد في خطة شركتك. يجد مدير الشركة حدودها في الإعدادات.',
    wrong_password: 'كلمة المرور الحالية غير صحيحة.',
    no_driver: 'لا سائق يأخذ هذا بعد. يحتاج إلى طلب مسند إلى سائق.',
    no_time: 'لا يتسع يوم السائق لهذا الطلب. لوحة التوزيع توضح السبب.',
    busy: 'ما زالت لدى هذا السائق طلبات. أسندها إلى غيره أولًا.',
    too_heavy: 'طلبات هذا السائق أثقل من حمولة هذه المركبة.',
    outside: 'لدى هذا السائق طلبات خارج هذه الساعات. انقلها على اللوحة أولًا.',
    no_proof: 'أضف صورة، أو توقيعًا مع الاسم.',
    failed: 'لم يستجب الخادم. تحقق من الاتصال وحاول مجددًا.',
  },

  today: {
    title: 'اليوم',
    list: 'طلبات تحتاج إليك',
    needs: (n) =>
      n === 0
        ? 'لا شيء يحتاج إليك الآن'
        : count(
            n,
            'طلب واحد يحتاج إليك',
            'طلبان يحتاجان إليك',
            'طلبات تحتاج إليك',
            'طلبًا يحتاج إليك',
            'طلب يحتاج إليك',
          ),
    help: 'اسحب الطلب إلى سائق، أو انقر عليه لترى ما يمكن فعله.',
    calm: 'لكل طلب سائق ووقت مناسب. تظهر المشكلات الجديدة هنا.',
    done: (delivered, all, moving) => `سُلّم ${delivered} من ${all}، وفي الطريق ${moving}`,
    drivers: 'سائقو اليوم',
    why(n) {
      switch (n.why) {
        case 'late':
          return `كان يجب تسليمه قبل ${clock(n.due)}`;
        case 'not_left':
          return `لم يبدأ ${q(n.driver)} بعد، والموعد المخطط ${clock(n.start)}`;
        case 'held':
          return `موقوف:\n${q(ar.hold(n.hold))}`;
        case 'overdue':
          return `متبقٍ من ${date(n.day, ar.locale)}`;
        case 'nobody':
          return `لا سائق له بعد، والمتوقع قبل ${clock(n.to)}`;
        case 'no_time':
          return `مُسند إلى ${q(n.driver)} دون وقت مخطط`;
        case 'tight':
          return ar.issue(n.issue);
      }
    },
    give: (driver, t) => `إسناد إلى ${q(driver)}، ${clock(t)}`,
    time: 'الوقت المعروض',
    timeHelp: 'اسحب لرؤية ما سيأتي، وانقر مرتين للعودة إلى الآن',
  },

  problems: {
    title: 'المشكلات',
    help: 'اسحب المشكلة إلى من يتولاها، أو انقر عليها لترى الطلب.',
    new: 'جديدة',
    you: 'أنت',
    solved: 'حُلّت اليوم',
    empty: 'لا شيء هنا',
    take: 'أنا أتولاها',
    assign: (driver, t) => `أسنده إلى ${q(driver)}، ${clock(t)}`,
    handed: (id, name) => `${q(name)} يتولى الطلب ${id}`,
    has: (name) => `${q(name)} يتولاها`,
    back: (id) => `لا أحد يتولى الطلب ${id} الآن`,
    still: (why) => `لم تُحل بعد. ${why}`,
    fine: (id) => `لم تعد في الطلب ${id} مشكلة`,
    by: (name) => `تولاها ${q(name)}`,
  },

  drive: {
    title: 'يومي',
    stops: 'محطات اليوم',
    none: 'لا محطات اليوم. تظهر المحطات الجديدة هنا عندما يسندها إليك منسّق التوزيع.',
    finished: 'انتهت كل المحطات',
    toDepot: 'العودة إلى المستودع',
    delivered: (n, all) => `سُلّم ${n} من ${all}`,
    planned: (t) => `مخطط الساعة ${clock(t)}`,
    inTime: (n) => `بعد ${hoursAr(n)}`,
    before: (t) => `قبل ${clock(t)}`,
    late: (n) => `متأخر ${hoursAr(n)}`,
    noTime: 'لا وقت مخطط',
    directions: 'الاتجاهات',
    call: 'اتصال',
    deliver: 'تسليم',
    trouble: 'الإبلاغ عن مشكلة',
    receiver: 'من يستلمه؟',
    sign: 'التوقيع',
    signHelp: 'وقّع هنا بالإصبع أو بالفأرة',
    clear: 'مسح',
    photo: 'التقاط صورة',
    another: 'التقاط صورة أخرى',
    drop: 'أو أفلت صورة هنا',
    notPhoto: 'هذا الملف ليس صورة. اختر ملفًا آخر.',
    proof: 'تكفي الصورة إذا لم يوقّع أحد.',
    confirm: 'تم التسليم',
    what: 'ما المشكلة؟',
    more: 'ما الذي يجب أن يعرفه منسّق التوزيع؟',
    report: 'إرسال البلاغ',
    said: {
      moving: (id) => `الطلب ${id} في الطريق`,
      delivered: (id) => `سُلّم الطلب ${id}`,
      held: (id) => `وصل بلاغك عن الطلب ${id} إلى منسّق التوزيع`,
    },
    share: 'مشاركة موقعي',
    sharing: {
      off: 'لا يرى منسّق التوزيع مكانك.',
      looking: 'جارٍ تحديد موقعك.',
      on: 'يراك منسّق التوزيع على الخريطة ما دامت هذه الشاشة مفتوحة.',
      weak: 'الموقع غير دقيق بعد. انتقل إلى مكان مكشوف.',
      blocked: 'المتصفح لا يعطي موقعك. اسمح بذلك في إعدادات المتصفح.',
      failed: 'لا يوجد اتصال. تُعاد المحاولة تلقائيًا.',
    },
    wheel: 'وميض الأضواء',
    speed: (n) => `${n} كم/س`,
  },

  routes: {
    title: 'المسارات',
    help: 'اسحب اللوحة لتغيير ترتيب المحطات، وانقر عليها مرتين لتثبيت وقتها.',
    drivers: 'السائقون',
    open: (n) =>
      n === 0
        ? 'لا محطات متبقية'
        : `بقيت ${count(n, 'محطة واحدة', 'محطتان', 'محطات', 'محطة', 'محطة')}`,
    saves: (n) => `أقصر بـ ${hoursAr(n)}`,
    onTime: 'يمكن الوصول في الموعد',
    stops: 'المحطات',
    none: 'لا محطات للتخطيط. اسحب إلى هنا طلبًا منتظرًا.',
    leg: (n) => `${n} د`,
    by: (t) => `حتى ${clock(t)}`,
    late: (t) => `متأخر، المطلوب قبل ${clock(t)}`,
    detour: (n) => `${minutes(n)} إضافية`,
    lock: 'تثبيت هذا الوقت',
    unlock: 'إلغاء تثبيت الوقت',
    openOrder: (id) => `فتح الطلب ${id}`,
    total: (n, meters) =>
      `بقي ${hoursAr(n)} من القيادة، ${Math.round(meters / 1000)} كم مع طريق العودة`,
    best: 'استخدام أفضل ترتيب',
    bestSaves: (n, meters) => `يوفّر ${hoursAr(n)} و${Math.round(meters / 1000)} كم.`,
    bestOnTime: 'ينتظر عدد أقل من العملاء بعد الموعد.',
    isBest: 'هذا أفضل ترتيب لهذه المحطات.',
    changed: (driver, t) => `مسار جديد لـ ${q(driver)}، آخر محطة ${clock(t)}`,
    van: 'السير على المسار',
    waiting: 'الطلبات المنتظرة',
    noneWaiting: 'لكل طلبات هذا اليوم سائق.',
    add: (n) => (n > 0 ? `إضافة، ${n} د أكثر` : 'إضافة، على الطريق'),
    depot: 'المستودع',
    whole: 'المسار كاملًا',
  },

  fleet: {
    title: 'الأسطول',
    help: 'اسحب مركبة إلى سائق أو إلى الساحة أو الورشة. مدّ الشريط لتغيير ساعات العمل.',
    add: 'إضافة مركبة',
    yard: 'ساحة المستودع',
    workshop: 'الورشة',
    noneInWorkshop: 'لا شيء للإصلاح',
    empty: 'لا مركبات بعد. أضف الأولى.',
    drivers: 'السائقون',
    noDrivers: 'لا سائقين بعد. يضيفهم مدير الشركة في صفحة الأشخاص.',
    noVehicle: 'بلا مركبة',
    carries: (n) => `${kg(n)} كغ`,
    service: (day) => `الصيانة ${day}`,
    due: (day) => `كان موعد الصيانة ${day}`,
    drag: (vehicle) => `اسحب ${q(vehicle)}`,
    given: (vehicle, driver) => `${q(driver)} يقود ${q(vehicle)}`,
    parked: (vehicle) => `${q(vehicle)} متاحة في الساحة`,
    repaired: (vehicle) => `${q(vehicle)} في الورشة`,
    works: (driver, a, b) => `دوام ${q(driver)} من ${clock(a)} إلى ${clock(b)}`,
    hours: 'ساعات العمل',
    left: (n) => `بقي اليوم ${hoursAr(n)}`,
    over: 'انتهى دوام اليوم',
    week: 'أيام الإجازة، انقر لتغييرها',
    isOff: (driver, day) => `${q(driver)} في إجازة ${day}`,
    isIn: (driver, day) => `${q(driver)} يعمل ${day}`,
    name: 'الاسم، مثل Van 12',
    capacity: 'الحمولة القصوى بالكيلوغرام',
    nextService: 'الصيانة القادمة',
    inside: 'المساحة الداخلية بالسنتيمتر إن قيست',
    insides: { length: 'الطول', width: 'العرض', height: 'الارتفاع' },
    from: 'يبدأ العمل',
    to: 'ينتهي العمل',
  },

  live: {
    title: 'الخريطة المباشرة',
    vehicles: 'المركبات',
    moving: (n) =>
      n === 0
        ? 'لا توجد مركبة على الطريق'
        : count(
            n,
            'مركبة واحدة على الطريق',
            'مركبتان على الطريق',
            'مركبات على الطريق',
            'مركبة على الطريق',
            'مركبة على الطريق',
          ),
    arrives: (to, minutes) => `إلى ${ar.place(to)}، ${minutes} د`,
    heading: (to) => `إلى ${ar.place(to)}`,
    door: (place) => `عند الباب في ${ar.place(place)}`,
    free: 'لا طلب على الطريق',
    silent: 'لا موقع بعد',
    speed: (n) => `${n} كم/س`,
    still: 'متوقفة',
    waitingList: 'الطلبات المنتظرة',
    waiting: (n) =>
      n === 0
        ? 'لا طلبات منتظرة'
        : count(n, 'طلب واحد منتظر', 'طلبان منتظران', 'طلبات منتظرة', 'طلبًا منتظرًا', 'طلب منتظر'),
    help: 'اسحب الطلب إلى مركبة. اضغط Shift واسحب على الخريطة لتحديد كل الطلبات في منطقة.',
    calm: 'لكل طلبات اليوم سائق.',
    selected: (n) => count(n, 'طلب واحد', 'طلبان', 'طلبات', 'طلبًا', 'طلب'),
    zoom: 'التكبير',
    streets: 'الشوارع، حرّكها بمفاتيح الأسهم',
    closer: 'تكبير',
    further: 'تصغير',
    city: 'المدينة كلها',
    live: 'مباشر',
    ago: (minutes) => `قبل ${minutes} د`,
    time: 'نظرة إلى الوراء',
    timeHelp: 'اسحب للرجوع حتى ساعة، وانقر مرتين للعودة إلى المباشر',
    simulated: 'مركبات تجريبية',
  },

  load: {
    title: 'التحميل',
    help: 'اسحب القطعة لنقلها وانقر عليها مرتين لتدويرها. اسحب بجانب المركبة لتنظر حولها.',
    vehicles: 'المركبات',
    none: 'لا مركبة لدى أي سائق بعد. أسند واحدة في صفحة الأسطول.',
    stops: (n) =>
      n === 0 ? 'لا شيء للتحميل' : count(n, 'محطة واحدة', 'محطتان', 'محطات', 'محطة', 'محطة'),
    full: (percent) => `ممتلئة ${percent}%`,
    dock: 'المركبة عند رصيف التحميل بالأبعاد الثلاثة',
    order: 'حمّل بهذا الترتيب',
    orderHelp: 'تدخل المحطة الأخيرة أولًا، فتبقى الأولى عند الباب.',
    empty: 'لا طلبات لهذه المركبة في هذا اليوم.',
    isIn: (n, all) => (n === all ? 'كل القطع في الداخل' : `في الداخل ${n} من ${all}`),
    blocked: (n) =>
      `${count(n, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة', 'قطعة')} لمحطات لاحقة في الطريق`,
    guess: 'المقاس مقدّر من وصف البضاعة',
    guessHold: 'مقاس داخلي معتاد. أدخل مقاس المركبة في صفحة الأسطول.',
    weight: (n, max) => `${kg(n)} من ${kg(max)} كغ`,
    room: (percent) => `${percent}% من المساحة`,
    left: (n) => `على الرصيف: ${count(n, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة', 'قطعة')}`,
    piece: (n, id) => `القطعة ${n} من الطلب ${id}`,
    turn: 'تدوير',
    takeOut: 'إخراج',
    putIn: 'إدخال',
    noRoom: 'لا مكان لهذه القطعة.',
    moved: (piece) => `نُقلت ${piece}`,
    out: (piece) => `${piece} على الرصيف`,
    packed: 'أُعيد الترتيب، المحطة الأخيرة أولًا',
    again: 'إعادة الترتيب',
    rest: 'رتّب الباقي',
    show: 'اعرض طريقة التحميل',
    stop: 'إيقاف',
    step: 'القطع المحمّلة',
    steps: (n, all) => `حُمّل ${n} من ${all}`,
    front: 'انظر من جهة الباب',
    keys: 'تنقل الأسهم القطعة المختارة، ويديرها الحرف R، ويخرجها مفتاح Delete.',
  },

  warehouse: {
    title: 'المستودع',
    help: 'اسحب الطرد إلى رف أو رصيف أو مستودع آخر. النقر المزدوج ينقله خطوة إلى الأمام.',
    hall: 'المستودع من الداخل بالأبعاد الثلاثة',
    warehouses: 'المستودعات',
    full: (used, all) => `الرفوف المستخدمة ${used} من ${all}`,
    none: 'لا مستودع لدى شركتك بعد.',
    add: 'إضافة مستودع',
    edit: 'تعديل المستودع',
    name: 'الاسم',
    racks: 'عدد الحوامل، في كل منها 12 رفًا',
    expect: 'تسجيل طرد قادم',
    what: 'ما هو؟',
    count: 'عدد القطع',
    forOrder: 'رقم الطلب إن كان تابعًا لطلب',
    day: 'متوقع يوم',
    at: 'الوقت',
    in: 'قادم',
    stock: 'في المخزون',
    out: 'يخرج اليوم',
    noIn: 'لا شيء في الطريق إلى هنا.',
    noStock: 'لا رف يحمل هذا.',
    noOut: 'لا طلبات تخرج اليوم.',
    find: 'ابحث في المخزون',
    pieces: (n) => count(n, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة', 'قطعة'),
    due: (at) => `متوقع ${clock(at)}`,
    late: (at) => `متأخر، كان متوقعًا ${clock(at)}`,
    from: (name) => `من ${q(name)}`,
    leaves: (at, driver) => `${clock(at)}، ${q(driver)}`,
    missing: 'البضاعة ليست هنا بعد',
    number: (id) => `الطرد ${id}`,
    order: (id) => `الطلب ${id}`,
    place: {
      coming: 'في الطريق',
      back: 'عائد',
      arrived: 'رصيف الاستلام',
      shelf: 'على رف',
      ready: 'رصيف الخروج',
      loaded: 'في المركبة',
      gone: 'غادر المبنى',
    },
    shelf: (code) => `الرف ${q(code)}`,
    next: {
      arrived: 'استلام',
      shelf: 'تخزين',
      ready: 'إلى الرصيف',
      sent: 'تحميل',
    },
    moveTo: 'نقل إلى',
    choose: 'اختر مكانًا',
    moved: (name, place) => `${q(name)}: ${place}`,
    pick: 'أخذ كمية لطلب',
    orderNumber: 'رقم الطلب',
    take: 'إلى رصيف الخروج',
    picked: (n, id) => `${kg(n)} للطلب ${id} على رصيف الخروج`,
    saved: (name) => `حُفظ ${q(name)}`,
    history: 'ما حدث',
    did: (what, note) => {
      const [a = '', b = ''] = note?.split(':') ?? [];
      return {
        coming: 'لم يصل بعد',
        arrived: 'استُلم على الرصيف',
        shelf: `وُضع على الرف ${q(a)}`,
        ready: note ? `نُقل من الرف ${q(note)} إلى الرصيف` : 'نُقل إلى رصيف الخروج',
        sent: 'حُمّل',
        added: 'سُجّل',
        edited: 'تغيّرت البيانات',
        counted: `العدد: ${a} سابقًا و${b} الآن`,
        picked: `أُخذ ${a} للطلب ${b}`,
        moved_on: `أُرسل إلى ${q(note ?? '')}`,
        called_back: `أُعيد إلى ${q(note ?? '')}`,
      }[what];
    },
    and: '، ',
    signs: { in: 'دخول', out: 'خروج' },
    reset: 'المستودع كاملًا',
  },

  shipments: {
    title: 'توصيلاتي',
    help: 'اسحب الشاحنة إلى أحد عناوينك لطلب توصيل إليه.',
    street: 'عناوينك',
    addAddress: 'إضافة عنوان',
    editAddress: 'تعديل العنوان',
    called: 'ما اسم هذا المكان لديك؟',
    save: 'حفظ هذا العنوان',
    here: 'توصيل إلى هنا',
    remove: 'إزالة',
    removed: (name) => `أُزيل ${q(name)}`,
    saved: (name) => `حُفظ ${q(name)}`,
    open: 'قادم إليك',
    noOpen: 'لا شيء في الطريق. اطلب توصيلًا متى احتجت.',
    past: 'توصيلات سابقة',
    noPast: 'تظهر هنا التوصيلات المنتهية.',
    again: 'اطلب مجددًا',
    all: 'كل الطلبات',
    news: 'المستجدات',
    noNews: 'نخبرك هنا بكل جديد عن توصيلاتك.',
    read: 'تحديد كمقروء',
    unread: 'جديد',
    arrives: (n) => (n < 2 ? 'عند بابك في أي لحظة' : `عند بابك خلال ${minutes(n)}`),
    onRoad: 'في الطريق إليك',
    planned: (at) => `الموعد المخطط نحو ${clock(at)}`,
    waiting: 'نبحث عن سائق',
    held: 'معلّق',
    window: (day, from, to) => `${day}، من ${clock(from)} إلى ${clock(to)}`,
    map: 'مكان الشاحنة الآن',
    did: {
      assigned: 'وجدنا سائقًا',
      planned: 'تغيّر الموعد',
      waiting: 'نبحث عن سائق من جديد',
      moving: 'في الطريق إليك',
      delivered: 'سُلّم',
      held: 'معلّق',
      cancelled: 'أُلغي',
    },
    to: (town) => `توصيل إلى ${town}`,
  },

  site: {
    name: 'Logistics',
    track: 'تتبّع توصيلة',
    tour: 'يوم توصيلة',
    signIn: 'تسجيل الدخول',
    code: 'رمز التتبّع',
    find: 'ابحث',
    badCode: 'الرمز من 12 خانة، من 0 إلى 9 ومن A إلى F، مثل \u20687F3A-92C1-B04E\u2069.',
    missing: 'لا توجد توصيلة بهذا الرمز',
    looking: 'نبحث عن توصيلتك',
    where: 'أين توصيلتي؟',
    whereHelp: 'اكتب الرمز الذي وصلك من الشركة المرسلة. لا تحتاج إلى حساب.',
    from: (company) => `من ${q(company)}`,
    held: 'الشركة على علم بذلك وتعمل على حله.',
    drive: 'أعد الشاحنة إلى الخلف لترى خطوة سابقة',
    step: {
      created: 'تم الطلب',
      assigned: 'وُجد سائق',
      moving: 'في الطريق',
      delivered: 'تم التسليم',
    },
    stepHelp: {
      created: 'الطلب لدى الشركة، مع عنوانه وموعده.',
      assigned: 'الطلب في قائمة سائق، وله موعد مخطط.',
      moving: 'ترى الآن الشاحنة على الخريطة والدقائق المتبقية.',
      delivered: 'سُلّم بتوقيع أو صورة.',
    },
    title: ['من أول ضوء', 'إلى آخر توصيلة.'],
    titleHelp: 'مرّر الصفحة، أو اسحب الصندوق على الطريق في الأسفل، وتابع توصيلة واحدة طوال يومها.',
    along: 'وقت اليوم',
    stops: [
      {
        name: 'يصل طلب جديد',
        says: 'يسحب العميل شاحنة إلى عنوانه، أو يكتبه المكتب. فيظهر فورًا على لوحة التوزيع.',
      },
      {
        name: 'المستودع يجهّزه',
        says: 'تُستلم البضاعة وتأخذ رفًا، ثم تقف عند الرصيف قبل أن تغادر شاحنتها.',
      },
      {
        name: 'السائق يستلم المسار',
        says: 'يضع منسّق التوزيع الطلب على سائق. وتُرتّب المحطات بأقل مسافة قيادة.',
      },
      {
        name: 'الجميع يراه قادمًا',
        says: 'يتابع المكتب الشاحنة على الخريطة المباشرة، ويرى من ينتظر الدقائق المتبقية.',
      },
      {
        name: 'تسليم مع إثبات',
        says: 'توقيع أو صورة عند الباب يُغلق الطلب. ويعرف المكتب قبل أن تستدير الشاحنة.',
      },
    ],
    again: 'انقر مرتين لتراه من جديد',
    drives: (from, to, time) => ['من ', from, ' إلى ', to, ' يستغرق الطريق نحو ', time, '.'],
    same: 'بضع دقائق',
    minutes: (n) => minutes(n),
    start: 'البداية',
    end: 'الوجهة',
    coverage:
      'اسحب الشاحنة أو البيت إلى منطقة أخرى، أو اضغط على اسم منطقة. الأوقات لحركة السير المعتادة نهارًا.',
    swap: 'بدّل بينهما',
    all: 'كل المناطق',
    ask: 'هل هناك شيء في الطريق إليك؟',
  },

  reports: {
    sentence: (onTime, all) => `وصل ${onTime} من ${all} في الموعد`,
    nothing: 'لا توصيلات هنا',
    period: (from, to) => `من ${from} إلى ${to}`,
    clear: 'عرض الكل',
    range: 'المدة',
    last: (n) => count(n, 'يوم واحد', 'يومان', 'أيام', 'يومًا', 'يوم'),
    ends: 'كيف انتهت التوصيلات',
    end: { on_time: 'في الموعد', late: 'متأخر', missed: 'لم يُسلَّم' },
    days: 'توصيلات كل يوم. تنقّل بالأسهم، ومع Shift تختار أيامًا أكثر.',
    day: (name, c) => `${q(name)}: في الموعد ${c.on_time}، متأخر ${c.late}، لم يُسلَّم ${c.missed}`,
    quiet: 'لا توصيلات',
    reasons: 'لماذا لم يُسلَّم',
    noReasons: 'سُلّم كل شيء هنا.',
    open: 'لم يكتمل',
    drivers: 'السائقون',
    areas: 'المناطق',
    share: (percent) => `${percent}% في الموعد`,
    list: 'الطلبات وراء هذه الأرقام',
    worst: (shown, all) => `أسوأ ${shown} من ${all}`,
    all: (n) => `${count(n, 'طلب واحد', 'طلبان', 'طلبات', 'طلبًا', 'طلب')}، الأسوأ أولًا`,
    table: 'الأيام في جدول',
    date: 'اليوم',
  },

  finances: {
    title: (month, left) =>
      left < 0
        ? `كلّف ${month} أكثر مما كسب بمقدار ${kg(-left)} درهم`
        : `يتبقى من ${month} حتى الآن ${kg(left)} درهم`,
    owed: (n) =>
      n
        ? `ما زال على العملاء ${kg(n)} درهم. احمل ذهب المتجر إلى صندوق النقود عندما يدفع.`
        : 'كل التوصيلات مدفوعة.',
    souk: 'عملاء لم يدفعوا بعد',
    shop: (name, n, orders) =>
      `على ${q(name)} مبلغ ${kg(n)} درهم مقابل ${count(orders, 'توصيل واحد', 'توصيلين', 'توصيلات', 'توصيلًا', 'توصيل')}`,
    since: (days) => `منذ ${count(days, 'يوم واحد', 'يومين', 'أيام', 'يومًا', 'يوم')}`,
    today: 'منذ اليوم',
    nothingOwed: 'لا شيء عليه',
    box: 'صندوق النقود',
    boxHelp: 'عرض آخر المدفوعات',
    lately: 'آخر المدفوعات',
    nothingPaid: 'لا مدفوعات بعد.',
    back: 'لم يُدفع',
    allPaid: 'الكل مدفوع',
    onePaid: 'مدفوع',
    paid: (name, n) => `دفع ${q(name)} ${kg(n)} درهم`,
    unpaid: 'سُجّل كغير مدفوع',
    unpriced: 'حدد الأسعار الناقصة أولًا.',
    feeOf: (id) => `سعر الطلب ${id} بالدرهم`,
    months: 'الأشهر الستة الأخيرة',
    monthsHelp: 'اختر شهرًا لترى تكاليفه.',
    income: 'التوصيلات',
    costs: 'التكاليف',
    left: 'المتبقي',
    month: (name, income, costs) =>
      `${name}: التوصيلات ${kg(income)} درهم، التكاليف ${kg(costs)} درهم، المتبقي ${kg(income - costs)} درهم`,
    spent: (month) => `تكاليف ${month}`,
    noCosts: 'لا تكاليف مسجلة لهذا الشهر.',
    kind: {
      salaries: 'الرواتب',
      fuel: 'الوقود',
      repairs: 'الإصلاحات',
      rent: 'الإيجار',
      tolls: 'الرسوم والمواقف',
      other: 'شيء آخر',
    },
    addCost: 'تسجيل تكلفة',
    what: 'مقابل ماذا',
    amount: 'درهم',
    day: 'اليوم',
    note: 'ملاحظة، إن شئت',
    add: 'إضافة التكلفة',
    added: (kind, n) => `سُجّلت التكلفة: ${kind}، ${kg(n)} درهم`,
    remove: (kind, n) => `حذف ${kind}، ${kg(n)} درهم`,
    removed: 'حُذفت التكلفة',
    prices: 'كم يكلف التوصيل',
    example: 'هذه الأسعار أمثلة. احفظ أسعارك.',
    sentence: (start, upTo, more) => [
      '',
      start,
      ' درهم حتى ',
      upTo,
      ' كغ، و',
      more,
      ' درهم لكل 10 كغ إضافية.',
    ],
    start: 'سعر التوصيل بالدرهم',
    upTo: 'الكيلوغرامات المشمولة',
    more: 'بالدرهم لكل 10 كغ إضافية',
    weigh: 'جرّب وزنًا',
    weighs: (weight, fee) => `توصيل ${kg(weight)} كغ يكلف ${kg(fee)} درهم`,
    newOnly:
      'تسري الأسعار الجديدة على الطلبات الجديدة. الطلبات الحالية تحتفظ بأسعارها. ضريبة القيمة المضافة غير مضافة.',
    savePrices: 'حفظ الأسعار',
    saved: 'حُفظت الأسعار',
  },

  settings: {
    title: 'الإعدادات',
    company: 'يُحفظ كل شيء هنا فورًا، وتتبعه كل الخطط.',
    own: 'حسابك',
    starts: (area) => ['تنطلق المركبات من ', area],
    depot: 'مكان انطلاق المركبات',
    move: 'اسحب المستودع إلى منطقة أخرى. الدقائق هي مدة القيادة منه.',
    minutes: (n) => `${n} د`,
    traffic: 'الازدحام',
    slower: (percent) =>
      percent ? `القيادة أطول بنسبة ${percent}% من الطرق الخالية` : 'الطرق خالية',
    fits: 'ما زالت كل طلبات اليوم مناسبة لخطتها.',
    tight: (n) =>
      `اليوم لم تعد الخطة تناسب ${count(n, 'طلبًا واحدًا', 'طلبين', 'طلبات', 'طلبًا', 'طلب')}`,
    hours: 'ساعات السائق الجديد',
    hoursHelp: 'يحتفظ السائقون الحاليون بساعاتهم.',
    from: 'من',
    to: 'إلى',
    name: 'اسم الشركة',
    save: 'حفظ',
    saved: 'حُفظ',
    subscription: (plan) => `خطتك هي ${plan}`,
    noSale: 'لتغيير الخطة أو الدفع، تواصل مع القائمين على المنصة.',
    use: { people: 'الموظفون', vehicles: 'المركبات', orders: 'الطلبات الجديدة هذا الشهر' },
    of: (used, most) => (most === null ? `${kg(used)}، بلا حد` : `${kg(used)} من ${kg(most)}`),
    password: 'كلمة مرورك',
    current: 'كلمة المرور الحالية',
    next: 'كلمة المرور الجديدة، 12 حرفًا أو أكثر',
    change: 'تغيير كلمة المرور',
    changed: 'تغيّرت كلمة مرورك، وسُجّل الخروج من الأجهزة الأخرى.',
  },

  nav: {
    label: 'الرئيسية',
    today: 'اليوم',
    drive: 'يومي',
    fleet: 'الأسطول',
    routes: 'المسارات',
    load: 'التحميل',
    warehouse: 'المستودع',
    problems: 'المشكلات',
    map: 'الخريطة المباشرة',
    board: 'لوحة التوزيع',
    orders: 'الطلبات',
    shipments: 'توصيلاتي',
    companies: 'الشركات',
    people: 'الأشخاص',
    finances: 'المالية',
    reports: 'التقارير',
    settings: 'الإعدادات',
    platform: 'المنصة',
    who: (name, role) => `${q(name)}، ${role}`,
    signOut: 'تسجيل الخروج',
  },

  signIn: {
    title: 'تسجيل الدخول',
    email: 'البريد الإلكتروني',
    password: 'كلمة المرور',
    show: 'إظهار',
    hide: 'إخفاء',
    submit: 'تسجيل الدخول',
    wrong: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    slow: 'محاولات كثيرة. انتظر دقيقة ثم حاول مجددًا.',
    road: 'نهار أو ليل',
    day: 'نهار',
    night: 'ليل',
    roadHelp: 'اضغط على الشاحنة أو اسحبها لاختيار شاشة فاتحة أو داكنة',
    sentence: ['من أول ضوء', 'إلى آخر توصيلة.'],
  },

  lists: {
    moved: (name, to) => `نُقل ${q(name)} إلى ${q(to)}`,
    saved: (name) => `حُفظ ${q(name)}`,
    added: (name) => `أُضيف ${q(name)}`,
    undo: 'تراجع',
    save: 'حفظ',
    cancel: 'إلغاء',
    name: 'الاسم',
    first: 'كلمة المرور الأولى، 12 حرفًا على الأقل',
  },

  orders: {
    title: 'الطلبات',
    add: 'طلب جديد',
    request: 'طلب توصيل',
    find: 'البحث عن طلب',
    findHint: 'رقم أو اسم أو منطقة أو بضاعة',
    all: 'الكل',
    stages: 'عرض فقط',
    none: 'لا يوجد طلب مطابق. جرّب كلمة أخرى أو اعرض كل المراحل.',
    empty: 'لا توجد طلبات بعد. ستظهر الطلبات الجديدة هنا.',
    more: 'تظهر أول 100 نتيجة فقط. استخدم البحث لتضييق القائمة.',
    columns: {
      id: 'الطلب',
      stage: 'المرحلة',
      town: 'التسليم إلى',
      customer: 'العميل',
      goods: 'البضاعة',
      kg: 'الوزن',
      day: 'الموعد',
      driver: 'السائق',
    },
    kg: (n) => `${kg(n)} كغ`,
    drag: (id) => `اسحب الطلب ${id}`,
    drivers: 'أفلت الطلب على سائق',
    nobody: 'لا أحد بعد',
    carries: (n) =>
      n === 0
        ? 'لا طلبات مفتوحة'
        : count(n, 'طلب مفتوح واحد', 'طلبان مفتوحان', 'طلبات مفتوحة', 'طلبًا مفتوحًا', 'طلب مفتوح'),
    assigned: (id, driver) => `أُسند الطلب ${id} إلى ${q(driver)}`,
    unassigned: (id) => `عاد الطلب ${id} إلى الانتظار`,
    fixed: (id, stage) => `لا يمكن نقل الطلب ${id} لأنه ${stage}.`,
    label: (id) => `الطلب ${id}`,
    phone: 'الهاتف',
    tracking: 'رمز التتبّع',
    address: 'العنوان',
    area: 'المنطقة',
    account: 'حساب العميل الذي يمكنه متابعته',
    noAccount: 'بدون',
    day: 'يوم التسليم',
    from: 'من',
    to: 'حتى',
    minutes: 'دقائق التوقف',
    weight: 'الوزن بالكيلوغرام',
    size: 'مقاس القطعة بالسنتيمتر إن كان معروفًا',
    sizes: { pieces: 'القطع', length: 'الطول', width: 'العرض', height: 'الارتفاع' },
    measures: (s) => `القطع: ${s.pieces}، ${s.length} × ${s.width} × ${s.height} سم`,
    edit: 'تعديل',
    history: 'السجل',
    planned: (t) => `مخطط الساعة ${clock(t)}`,
    why: 'ما سبب الإيقاف؟',
    hold: 'إيقاف الطلب',
    choose: 'اختر سائقًا',
    other: 'تغيير السائق',
    next: {
      assigned: 'إسناد',
      waiting: 'إعادة إلى الانتظار',
      moving: 'بدء الرحلة',
      delivered: 'تأكيد التسليم',
      held: 'إيقاف الطلب',
      cancelled: 'إلغاء الطلب',
    },
    sure: 'لا يمكن إعادة فتح الطلب بعد إلغائه. هل تريد إلغاءه؟',
    keep: 'الاحتفاظ بالطلب',
    toDrive: 'فتح في يومي',
    price: 'السعر',
    noPrice: 'لم يُحدد بعد',
    paid: 'مدفوع',
    willCost: (n) => `تكلفة هذا التوصيل ${kg(n)} درهم.`,
    receivedBy: (name) => `استلمه ${q(name)}`,
    signature: 'التوقيع',
    photo: 'صورة من الباب',
    event: {
      created: 'أُنشئ الطلب',
      edited: 'تغيّرت التفاصيل',
      assigned: 'أُسند',
      planned: 'وقت جديد',
      waiting: 'عاد إلى الانتظار',
      moving: 'في الطريق',
      delivered: 'تم التسليم',
      held: 'أُوقف',
      cancelled: 'أُلغي',
      handed: 'أُحيلت المشكلة',
    },
  },

  companies: {
    title: 'الشركات',
    help: 'اسحب الشركة إلى خطة أخرى. انقر عليها لتعديلها.',
    add: 'إضافة شركة',
    empty: 'لا توجد شركة على هذه الخطة',
    people: (n) => count(n, 'شخص واحد', 'شخصان', 'أشخاص', 'شخصًا', 'شخص'),
    ended: (date) => `انتهى في ${date}`,
    closed: 'أغلقتها أنت',
    company: 'اسم الشركة',
    plan: 'الخطة',
    end: 'مدفوع حتى',
    until: (date) => `مدفوع حتى ${date}`,
    open: 'يمكن لأشخاص هذه الشركة تسجيل الدخول',
    adminName: 'اسم أول مدير للشركة',
    adminEmail: 'البريد الإلكتروني لمدير الشركة',
    aed: (n) => `${kg(n)} درهم`,
    income: (n) => `تدرّ الاشتراكات ${kg(n)} درهم شهريًا.`,
    price: (n) => (n ? `${kg(n)} درهم شهريًا` : 'مجانًا'),
    allows: (p) =>
      LIMITS.some((what) => p[what] !== null)
        ? LIMITS.flatMap((what) => (p[what] === null ? [] : [LIMIT[what](p[what])])).join('، ')
        : 'بلا حدود',
    example: 'مثال، انقر لتحديد قيمك',
    change: (plan) => `تعديل خطة ${plan}`,
    over: (what, used, most) => `${LIMIT[what](used)}، والخطة تسمح بـ ${kg(most)}`,
    priceOf: 'السعر الشهري بالدرهم',
    most: {
      people: 'أقصى عدد للموظفين، دون العملاء',
      vehicles: 'أقصى عدد للمركبات',
      orders: 'أقصى عدد للطلبات الجديدة شهريًا',
    },
    noLimit: 'بلا حد',
    limitHelp: 'الشركة التي تجاوزت الحد تحتفظ بكل ما لديها، لكنها لا تضيف المزيد حتى يتوفر مكان.',
    payments: 'المدفوعات',
    months: 'الأشهر',
    amount: 'المبلغ بالدرهم',
    record: 'تسجيل الدفعة',
    received: (company, n) => `دفعت ${q(company)} ${kg(n)} درهم`,
    takenBack: 'أُلغيت الدفعة',
    noPayments: 'لا دفعات مسجلة بعد',
  },

  people: {
    title: 'الأشخاص',
    help: 'اسحب الشخص إلى دور آخر. انقر عليه لتعديله.',
    add: 'إضافة شخص',
    empty: 'لا أحد في هذا الدور',
    closed: 'لا يمكنه تسجيل الدخول',
    you: 'أنت',
    role: 'الدور',
    email: 'البريد الإلكتروني',
    open: 'يمكنه تسجيل الدخول',
    fleet: 'المركبة وساعات العمل والإجازات',
  },
};
