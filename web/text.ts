import type { Plan, Problem, Role } from '../shared/api.ts';
import type { Stage } from '../shared/orders.ts';
import { PLACES } from '../shared/places.ts';
import { clock, type Issue } from './board/plan.ts';

export const kg = (n: number) => n.toLocaleString('en-GB');

const en = {
  language: 'English',
  locale: 'en-GB',
  place: (name: string) => name,

  stage: {
    waiting: 'Waiting',
    assigned: 'Assigned',
    moving: 'On the road',
    delivered: 'Delivered',
    held: 'On hold',
    cancelled: 'Cancelled',
  } as Record<Stage, string>,

  issue(i: Issue): string {
    switch (i.is) {
      case 'gone':
        return `Order ${i.id} no longer exists`;
      case 'held':
        return `Order ${i.id} is on hold. ${i.hold}`;
      case 'started':
        return `Order ${i.id} is already ${i.stage === 'moving' ? 'on the road' : 'delivered'}`;
      case 'past':
        return `${clock(i.start)} has already passed`;
      case 'hours':
        return `${i.driver} works ${clock(i.from)} to ${clock(i.to)}`;
      case 'heavy':
        return `${i.vehicle} would be ${kg(i.kg)} kg overweight`;
      case 'overlap':
        return `${i.driver} has another stop at that time`;
      case 'drive':
        return `${i.drive} min drive from ${i.from} to ${i.to}, only ${i.free} min free`;
      case 'window':
        return `${i.customer} expects delivery ${clock(i.from)} to ${clock(i.to)}`;
      case 'full':
        return 'No free time left';
      case 'mixed':
        return 'Select stops of one driver to shift them together';
    }
  },

  board: {
    title: 'Dispatch board',
    plan: 'Plan',
    date: 'Saturday 26 December, demo data',
    waiting: 'Waiting for a driver',
    waitingList: 'Waiting orders',
    noneWaiting: 'Every order has a driver. New orders appear here as they are confirmed.',
    by: (t: number) => `by ${clock(t)}`,
    kg: (customer: string, n: number) => `${customer}, ${kg(n)} kg`,
    showOnly: 'Show only',
    undo: 'Undo',
    moveOrders: (n: number) => (n > 1 ? `Move ${n} orders` : 'Move order'),
    moreHours: 'Show more hours',
    fewerHours: 'Show fewer hours',
    find: 'Find an order',
    findHint: 'Order, customer or town',
    timeShown: 'Time shown on the map',
    timeHelp: 'Drag to look ahead, double click for now',
    free: (vehicle: string, n: number) => `${vehicle}, ${kg(n)} kg free`,
    noFit: 'Does not fit',
    freeAt: (t: number) => `Free at ${clock(t)}`,
    order: (id: number, customer: string, town: string, stage: string, start: number | null) =>
      `Order ${id}, ${customer}, ${town}, ${stage}${start === null ? '' : `, ${clock(start)}`}`,
    undone: 'Last change undone',
    notMoved: (why: string) => `Not moved. ${why}.`,
    notChanged: (why: string) => `Not changed. ${why}.`,
    assigned: (ids: number[], driver: string, t: number, warnings: string[]) =>
      `${ids.length === 1 ? `Order ${ids[0]}` : `${ids.length} orders`} assigned to ${driver}, ${clock(t)}.${warnings.map((w) => ` ${w}.`).join('')}`,
    takes: (id: number, minutes: number) => `Order ${id} now takes ${minutes} minutes at the door`,
    toWaiting: (ids: number[]) =>
      `${ids.length === 1 ? `Order ${ids[0]}` : `${ids.length} orders`} moved to waiting`,
    released: (id: number) => `Order ${id} released`,
    stays: (id: number, stage: Stage) =>
      `Order ${id} is ${en.stage[stage].toLowerCase()} and stays where it is.`,
    expected: (a: number, b: number) => `Expected ${clock(a)} to ${clock(b)}`,
    drive: (n: number, from: string) => `${n} min drive from ${from}`,
    cannotMove: 'Cannot be moved',
  },

  map: {
    title: 'Map',
    height: 'Map height',
    at: (t: number) => `On the road at ${clock(t)}`,
    vehicles: (t: number) => `Vehicles at ${clock(t)}`,
    play: 'Play the day',
    pause: 'Pause',
    now: 'Back to now',
    starts: (t: number) => `Starts at ${clock(t)}`,
    driving: (to: string, t: number) => `On the way to ${to}, arrives ${clock(t)}`,
    unloading: (place: string, t: number) => `Unloading in ${place} until ${clock(t)}`,
    done: (place: string) => `Free, last stop ${place}`,
    depot: (t: number) => `At the depot until ${clock(t)}`,
    idle: (place: string, t: number) => `Waiting in ${place} until ${clock(t)}`,
  },

  menu: {
    label: 'Order commands',
    open: 'Open order',
    assign: 'Assign to',
    drivers: 'Drivers',
    earlier: '15 minutes earlier',
    later: '15 minutes later',
    waiting: 'Move to waiting',
    release: 'Release hold',
  },

  panel: {
    label: (id: number) => `Order ${id}`,
    close: 'Close',
    order: 'Order',
    to: 'Deliver to',
    goods: 'Goods',
    expects: 'Customer expects',
    span: (a: number, b: number) => `${clock(a)} to ${clock(b)}`,
    driver: 'Driver',
    nobody: 'Nobody yet',
    arrives: 'Arrives',
    driverFirst: 'Choose a driver first',
    door: 'Time at the door',
    minutes: (n: number) => `${n} minutes`,
  },

  role: {
    super_admin: 'Super Admin',
    company_admin: 'Company Admin',
    operations_manager: 'Operations Manager',
    dispatcher: 'Dispatcher',
    warehouse_manager: 'Warehouse Manager',
    driver: 'Driver',
    customer: 'Customer',
  } as Record<Role, string>,

  plan: { trial: 'Trial', standard: 'Standard', premium: 'Premium' } as Record<Plan, string>,

  problem: {
    signed_out: 'You are signed out. Sign in again to continue.',
    closed: 'This account is closed. Ask your administrator to open it again.',
    forbidden: 'Your role does not allow this.',
    invalid: 'Some details are missing or not valid. Check the form and try again.',
    not_found: 'This no longer exists. Reload the page to see the current list.',
    email_taken: 'Another account already uses this email.',
    yourself: 'You cannot change your own role or close your own account.',
    changed: 'Someone else changed this order just now. Look at it again before you go on.',
    failed: 'The server did not answer. Check your connection and try again.',
  } as Record<Problem, string>,

  nav: {
    label: 'Main',
    board: 'Dispatch board',
    orders: 'Orders',
    companies: 'Companies',
    people: 'People',
    platform: 'Platform',
    who: (name: string, role: string) => `${name}, ${role}`,
    signOut: 'Sign out',
  },

  signIn: {
    title: 'Sign in',
    email: 'Email',
    password: 'Password',
    show: 'Show',
    hide: 'Hide',
    submit: 'Sign in',
    wrong: 'The email or password is not correct.',
    slow: 'Too many attempts. Wait a minute and try again.',
    road: 'Day or night',
    day: 'Day',
    night: 'Night',
    roadHelp: 'Press or drag the van to choose a light or dark screen',
    cityHelp: 'Click a building to send it a delivery. Drag to look around.',
  },

  lists: {
    moved: (name: string, to: string) => `${name} moved to ${to}`,
    saved: (name: string) => `${name} saved`,
    added: (name: string) => `${name} added`,
    undo: 'Undo',
    save: 'Save',
    cancel: 'Cancel',
    name: 'Name',
    first: 'First password, at least 12 characters',
  },

  orders: {
    title: 'Orders',
    add: 'New order',
    request: 'Request a delivery',
    find: 'Find an order',
    findHint: 'Number, name, area or goods',
    all: 'All',
    stages: 'Show only',
    none: 'No order matches. Try another word or show all stages.',
    empty: 'No orders yet. New ones appear here.',
    more: 'Only the first 100 are shown. Search to narrow them down.',
    columns: {
      id: 'Order',
      stage: 'Stage',
      town: 'Deliver to',
      customer: 'Customer',
      goods: 'Goods',
      kg: 'Weight',
      day: 'Expected',
      driver: 'Driver',
    },
    kg: (n: number) => `${kg(n)} kg`,
    drag: (id: number) => `Drag order ${id}`,
    drivers: 'Drop an order on a driver',
    nobody: 'Nobody yet',
    carries: (n: number) => (n === 1 ? '1 open order' : `${n} open orders`),
    assigned: (id: number, driver: string) => `Order ${id} assigned to ${driver}`,
    unassigned: (id: number) => `Order ${id} is waiting again`,
    fixed: (id: number, stage: string) => `Order ${id} is ${stage.toLowerCase()} and cannot move.`,
    label: (id: number) => `Order ${id}`,
    phone: 'Phone',
    address: 'Address',
    area: 'Area',
    account: 'Customer account that can follow it',
    noAccount: 'None',
    day: 'Delivery day',
    from: 'From',
    to: 'Until',
    minutes: 'Minutes at the door',
    weight: 'Weight in kg',
    edit: 'Edit',
    history: 'History',
    why: 'Why is it on hold?',
    hold: 'Put on hold',
    choose: 'Choose a driver',
    other: 'Change driver',
    next: {
      assigned: 'Assign',
      waiting: 'Back to waiting',
      moving: 'Start the drive',
      delivered: 'Mark as delivered',
      held: 'Put on hold',
      cancelled: 'Cancel order',
    },
    sure: 'A cancelled order cannot be opened again. Cancel it?',
    keep: 'Keep order',
    event: {
      created: 'Order created',
      edited: 'Details changed',
      assigned: 'Assigned',
      waiting: 'Back to waiting',
      moving: 'On the road',
      delivered: 'Delivered',
      held: 'On hold',
      cancelled: 'Cancelled',
    },
  },

  companies: {
    title: 'Companies',
    help: 'Drag a company to another plan. Click it to edit.',
    add: 'Add company',
    empty: 'No company on this plan',
    people: (n: number) => (n === 1 ? '1 person' : `${n} people`),
    paidUntil: (date: string) => `Paid until ${date}`,
    ended: (date: string) => `Ended ${date}`,
    closed: 'Closed by you',
    company: 'Company name',
    plan: 'Plan',
    until: 'Paid until',
    open: 'People of this company can sign in',
    adminName: 'Name of its first Company Admin',
    adminEmail: 'Email of that Company Admin',
  },

  people: {
    title: 'People',
    help: 'Drag a person to another role. Click them to edit.',
    add: 'Add person',
    empty: 'Nobody has this role',
    closed: 'Cannot sign in',
    you: 'You',
    role: 'Role',
    email: 'Email',
    open: 'Can sign in',
  },
};

export type Text = typeof en;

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

const ar: Text = {
  language: 'العربية',
  locale: 'ar-AE-u-nu-latn',
  place: (name) => PLACES[name]?.ar ?? q(name),

  stage: {
    waiting: 'بالانتظار',
    assigned: 'مُسند',
    moving: 'في الطريق',
    delivered: 'تم التسليم',
    held: 'موقوف',
    cancelled: 'ملغى',
  },

  issue(i) {
    switch (i.is) {
      case 'gone':
        return `الطلب ${i.id} لم يعد موجودًا`;
      case 'held':
        return `الطلب ${i.id} موقوف. ${q(i.hold)}`;
      case 'started':
        return `الطلب ${i.id} ${i.stage === 'moving' ? 'في الطريق بالفعل' : 'تم تسليمه بالفعل'}`;
      case 'past':
        return `الساعة ${clock(i.start)} قد مضت`;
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
      case 'full':
        return 'لا يوجد وقت متاح';
      case 'mixed':
        return 'حدّد محطات سائق واحد لتحريكها معًا';
    }
  },

  board: {
    title: 'لوحة التوزيع',
    plan: 'الخطة',
    date: 'السبت 26 ديسمبر، بيانات تجريبية',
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
    changed: 'غيّر شخص آخر هذا الطلب للتو. راجعه مجددًا قبل المتابعة.',
    failed: 'لم يستجب الخادم. تحقق من الاتصال وحاول مجددًا.',
  },

  nav: {
    label: 'الرئيسية',
    board: 'لوحة التوزيع',
    orders: 'الطلبات',
    companies: 'الشركات',
    people: 'الأشخاص',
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
    cityHelp: 'انقر على مبنى لإرسال توصيلة إليه. اسحب لتنظر حولك.',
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
    address: 'العنوان',
    area: 'المنطقة',
    account: 'حساب العميل الذي يمكنه متابعته',
    noAccount: 'بدون',
    day: 'يوم التسليم',
    from: 'من',
    to: 'حتى',
    minutes: 'دقائق التوقف',
    weight: 'الوزن بالكيلوغرام',
    edit: 'تعديل',
    history: 'السجل',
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
    event: {
      created: 'أُنشئ الطلب',
      edited: 'تغيّرت التفاصيل',
      assigned: 'أُسند',
      waiting: 'عاد إلى الانتظار',
      moving: 'في الطريق',
      delivered: 'تم التسليم',
      held: 'أُوقف',
      cancelled: 'أُلغي',
    },
  },

  companies: {
    title: 'الشركات',
    help: 'اسحب الشركة إلى خطة أخرى. انقر عليها لتعديلها.',
    add: 'إضافة شركة',
    empty: 'لا توجد شركة على هذه الخطة',
    people: (n) => count(n, 'شخص واحد', 'شخصان', 'أشخاص', 'شخصًا', 'شخص'),
    paidUntil: (date) => `مدفوع حتى ${date}`,
    ended: (date) => `انتهى في ${date}`,
    closed: 'أغلقتها أنت',
    company: 'اسم الشركة',
    plan: 'الخطة',
    until: 'مدفوع حتى',
    open: 'يمكن لأشخاص هذه الشركة تسجيل الدخول',
    adminName: 'اسم أول مدير للشركة',
    adminEmail: 'البريد الإلكتروني لمدير الشركة',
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
  },
};

export const text = { en, ar };
export type Lang = keyof typeof text;
