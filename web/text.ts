import type { ReactNode } from 'react';
import type { Plan, Problem, Role } from '../shared/api.ts';
import { clock } from '../shared/clock.ts';
import type { CostKind } from '../shared/finances.ts';
import type { Size } from '../shared/load.ts';
import { REASONS, type Reason, type Stage } from '../shared/orders.ts';
import type { Counts, End } from '../shared/reports.ts';
import type { News } from '../shared/shipments.ts';
import { LIMITS, type Limit, type PlanTerms } from '../shared/subscription.ts';
import type { ParcelEvent, Place } from '../shared/warehouse.ts';
import type { Issue, Need } from './board/plan.ts';

/** A driver picks a reason from a list; it is saved in English words of our own, with their remark after it. */
export const inWords = (reasons: Record<Reason, string>) => (hold: string) => {
  const reason = REASONS.find((r) => hold === r || hold.startsWith(`${r}. `));
  return reason ? reasons[reason] + hold.slice(reason.length) : hold;
};

export const kg = (n: number) => n.toLocaleString('en-GB');
/** Fils as dirhams, such as 1,234.50. */
export const fils = (n: number) =>
  (n / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const date = (day: string, locale = 'en-GB') =>
  new Date(day).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });

const hours = (n: number) =>
  n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`;

const LIMIT: Record<Limit, string> = {
  people: 'staff',
  vehicles: 'vehicles',
  orders: 'orders a month',
};

export const en = {
  language: 'English',
  locale: 'en-GB',
  /** Two facts in one line. */
  join: (a: string, b: string) => `${a}, ${b}`,
  place: (name: string) => name,

  stage: {
    waiting: 'Waiting',
    assigned: 'Assigned',
    moving: 'On the road',
    delivered: 'Delivered',
    held: 'On hold',
    cancelled: 'Cancelled',
  } as Record<Stage, string>,

  reason: {
    nobody_home: 'Nobody there',
    wrong_address: 'Wrong address',
    refused: 'Customer refused it',
    damaged: 'Goods are damaged',
    no_access: 'Could not get to the door',
  } as Record<Reason, string>,
  hold: (hold: string): string => inWords(en.reason)(hold),

  issue(i: Issue): string {
    switch (i.is) {
      case 'gone':
        return `Order ${i.id} no longer exists`;
      case 'held':
        return `Order ${i.id} is on hold. ${en.hold(i.hold)}`;
      case 'started':
        return `Order ${i.id} is already ${i.stage === 'moving' ? 'on the road' : 'delivered'}`;
      case 'past':
        return `${clock(i.start)} has already passed`;
      case 'no_vehicle':
        return `${i.driver} has no vehicle. Give them one under Fleet`;
      case 'off':
        return `${i.driver} has the day off`;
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
      case 'other_day':
        return `Order ${i.id} is from an earlier day. Open it and choose a new day first`;
      case 'full':
        return 'No free time left';
      case 'mixed':
        return 'Select stops of one driver to shift them together';
    }
  },

  board: {
    title: 'Dispatch board',
    plan: 'Plan',
    day: 'Day shown',
    demo: (t: number) => `Demo clock, ${clock(t)}`,
    noVehicle: 'No vehicle yet',
    off: 'Day off',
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
    whole: 'Address, phone and history',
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
    unconfirmed: 'Open the link in the email we sent you first.',
    closed: 'This account is closed. Ask your administrator to open it again.',
    forbidden: 'Your role does not allow this.',
    invalid: 'Some details are missing or not valid. Check the form and try again.',
    not_found: 'This no longer exists. Reload the page to see the current list.',
    email_taken: 'Another account already uses this email.',
    yourself: 'You cannot change your own role or close your own account.',
    changed: 'Someone else changed this just now. Look at it again before you go on.',
    taken: 'Something already stands on that shelf.',
    full: 'The plan of your company has no room for more. A Company Admin finds its limits in Settings.',
    fixed:
      'This password is fixed. It changes only through a link by email, and this account has no confirmed address.',
    no_driver: 'No driver takes this out yet. It needs an order that has a driver.',
    no_time: 'This does not fit into the driver’s day. The dispatch board shows why.',
    busy: 'This driver still has orders. Give those to someone else first.',
    too_heavy: 'The orders of this driver are too heavy for that vehicle.',
    outside: 'This driver has orders outside those hours. Move them on the board first.',
    no_proof: 'Add a photo, or a signature with a name.',
    slow: 'Too many tries from your connection. Try again in an hour.',
    failed: 'The server did not answer. Check your connection and try again.',
  } as Record<Problem, string>,

  today: {
    title: 'Today',
    list: 'Orders that need you',
    needs: (n: number) =>
      n === 0 ? 'Nothing needs you now' : n === 1 ? '1 order needs you' : `${n} orders need you`,
    help: 'Drag an order to a driver, or click it to see what to do.',
    calm: 'Every order has a driver and a time that works. New problems appear here.',
    done: (delivered: number, all: number, moving: number) =>
      `${delivered} of ${all} delivered, ${moving} on the road`,
    drivers: 'Drivers today',
    why(n: Need): string {
      switch (n.why) {
        case 'late':
          return `Should have been delivered by ${clock(n.due)}`;
        case 'not_left':
          return `${n.driver} has not started, planned for ${clock(n.start)}`;
        case 'held':
          return `On hold. ${en.hold(n.hold)}`;
        case 'overdue':
          return `Left over from ${date(n.day)}`;
        case 'nobody':
          return `Nobody drives it yet, expected by ${clock(n.to)}`;
        case 'no_time':
          return `${n.driver} has it, but at no planned time`;
        case 'tight':
          return en.issue(n.issue);
      }
    },
    give: (driver: string, t: number) => `Assign to ${driver}, ${clock(t)}`,
    time: 'Time shown',
    timeHelp: 'Drag to look ahead, double click for now',
  },

  problems: {
    title: 'Problems',
    help: 'Drag a problem to whoever takes care of it, or click it to see the order.',
    new: 'New',
    you: 'You',
    solved: 'Solved today',
    empty: 'Nothing here',
    take: 'I take it',
    assign: (driver: string, t: number) => `Give to ${driver}, ${clock(t)}`,
    handed: (id: number, name: string) => `${name} takes care of order ${id}`,
    has: (name: string) => `${name} takes care of it`,
    back: (id: number) => `Nobody takes care of order ${id} now`,
    still: (why: string) => `Not solved yet. ${why}`,
    fine: (id: number) => `Order ${id} has no problem any more`,
    by: (name: string) => `${name} took care of it`,
  },

  drive: {
    title: 'My day',
    stops: 'Stops today',
    none: 'No stops today. New ones appear here when your dispatcher assigns them.',
    finished: 'Every stop is done',
    toDepot: 'Back to the depot',
    delivered: (n: number, all: number) => `${n} of ${all} delivered`,
    planned: (t: number) => `Planned for ${clock(t)}`,
    inTime: (n: number) => `in ${hours(n)}`,
    before: (t: number) => `before ${clock(t)}`,
    late: (n: number) => `${hours(n)} late`,
    noTime: 'No planned time',
    directions: 'Directions',
    call: 'Call',
    deliver: 'Deliver',
    trouble: 'Report a problem',
    receiver: 'Who receives it?',
    sign: 'Signature',
    signHelp: 'Sign here with a finger or the mouse',
    clear: 'Clear',
    photo: 'Take a photo',
    another: 'Take another photo',
    drop: 'or drop one here',
    notPhoto: 'This file is not a photo. Choose another one.',
    proof: 'A photo is enough when nobody signs.',
    confirm: 'Delivered',
    what: 'What went wrong?',
    more: 'Anything your dispatcher should know',
    report: 'Send report',
    said: {
      moving: (id: number) => `Order ${id} is on the road`,
      delivered: (id: number) => `Order ${id} is delivered`,
      held: (id: number) => `Your dispatcher knows about order ${id}`,
    },
    share: 'Share my location',
    sharing: {
      off: 'Your dispatcher cannot see where you are.',
      looking: 'Looking for your position.',
      on: 'Your dispatcher sees you on the map while this screen is open.',
      weak: 'The position is not exact enough yet. Move into the open.',
      blocked: 'Your browser does not give your position. Allow it in the browser settings.',
      failed: 'No connection. It tries again by itself.',
    },
    wheel: 'Flash the lights',
    speed: (n: number) => `${n} km/h`,
  },

  routes: {
    title: 'Routes',
    help: 'Drag a sign to change the order of the stops. Double click it to lock its time.',
    drivers: 'Drivers',
    open: (n: number) => (n === 0 ? 'No stops left' : n === 1 ? '1 stop left' : `${n} stops left`),
    saves: (minutes: number) => `${hours(minutes)} shorter`,
    onTime: 'On time possible',
    stops: 'Stops',
    none: 'No stops to plan. Drag a waiting order here.',
    leg: (minutes: number) => `${minutes} min`,
    by: (t: number) => `until ${clock(t)}`,
    late: (t: number) => `too late, wanted by ${clock(t)}`,
    detour: (minutes: number) => `${minutes} min detour`,
    lock: 'Lock this time',
    unlock: 'Unlock this time',
    openOrder: (id: number) => `Open order ${id}`,
    total: (minutes: number, meters: number) =>
      `${hours(minutes)} of driving left, ${Math.round(meters / 1000)} km with the way back`,
    best: 'Use the best order',
    bestSaves: (minutes: number, meters: number) =>
      `Saves ${hours(minutes)} and ${Math.round(meters / 1000)} km.`,
    bestOnTime: 'Fewer customers wait too long.',
    isBest: 'This is the best order of these stops.',
    changed: (driver: string, t: number) => `New route for ${driver}, last stop at ${clock(t)}`,
    van: 'Drive the route',
    waiting: 'Waiting orders',
    noneWaiting: 'Every order of this day has a driver.',
    add: (minutes: number) => (minutes > 0 ? `Add, ${minutes} min more` : 'Add, on the way'),
    depot: 'Depot',
    whole: 'Whole route',
  },

  fleet: {
    title: 'Fleet',
    help: 'Drag a vehicle to a driver, the yard or the workshop. Stretch a bar to change the hours.',
    add: 'Add vehicle',
    yard: 'Depot yard',
    workshop: 'Workshop',
    noneInWorkshop: 'Nothing to repair',
    empty: 'No vehicles yet. Add the first one.',
    drivers: 'Drivers',
    noDrivers: 'No drivers yet. A Company Admin adds them under People.',
    noVehicle: 'No vehicle',
    carries: (n: number) => `${kg(n)} kg`,
    service: (day: string) => `Service ${day}`,
    due: (day: string) => `Service was due ${day}`,
    drag: (vehicle: string) => `Drag ${vehicle}`,
    given: (vehicle: string, driver: string) => `${driver} drives ${vehicle}`,
    parked: (vehicle: string) => `${vehicle} is free in the yard`,
    repaired: (vehicle: string) => `${vehicle} is in the workshop`,
    works: (driver: string, a: number, b: number) => `${driver} works ${clock(a)} to ${clock(b)}`,
    hours: 'Working hours',
    left: (n: number) => `${hours(n)} left today`,
    over: 'Finished for today',
    week: 'Days off, click to change',
    isOff: (driver: string, day: string) => `${driver} is off on ${day}`,
    isIn: (driver: string, day: string) => `${driver} works on ${day}`,
    name: 'Name, such as Van 12',
    capacity: 'It can carry, in kg',
    nextService: 'Next service',
    inside: 'Room inside in cm, if measured',
    insides: { length: 'Length', width: 'Width', height: 'Height' },
    from: 'Starts work at',
    to: 'Ends work at',
  },

  live: {
    title: 'Live map',
    vehicles: 'Vehicles',
    moving: (n: number) =>
      n === 0
        ? 'No vehicle is on the road'
        : n === 1
          ? '1 vehicle on the road'
          : `${n} vehicles on the road`,
    arrives: (to: string, minutes: number) => `To ${to}, ${minutes} min`,
    heading: (to: string) => `To ${to}`,
    door: (place: string) => `At the door in ${place}`,
    free: 'No order on the road',
    silent: 'No position yet',
    speed: (n: number) => `${n} km/h`,
    still: 'Standing still',
    waitingList: 'Waiting orders',
    waiting: (n: number) =>
      n === 0 ? 'No order is waiting' : n === 1 ? '1 order waiting' : `${n} orders waiting`,
    help: 'Drag an order onto a vehicle. Hold Shift and drag on the map to select every order in an area.',
    calm: 'Every order of today has a driver.',
    selected: (n: number) => `${n} orders`,
    zoom: 'Zoom',
    streets: 'Streets, move them with the arrow keys',
    closer: 'Zoom in',
    further: 'Zoom out',
    city: 'Whole city',
    live: 'Live',
    ago: (minutes: number) => `${minutes} min ago`,
    time: 'Look back',
    timeHelp: 'Drag to look back up to an hour, double click for live',
    simulated: 'Simulated vehicles',
  },

  load: {
    title: 'Load',
    help: 'Drag a piece to move it, double click to turn it. Drag beside the vehicle to look around it.',
    vehicles: 'Vehicles',
    none: 'No driver has a vehicle yet. Give them one on the Fleet page.',
    stops: (n: number) => (n === 0 ? 'Nothing to load' : n === 1 ? '1 stop' : `${n} stops`),
    full: (percent: number) => `${percent}% full`,
    dock: 'The vehicle at the loading dock, in 3D',
    order: 'Load in this order',
    orderHelp: 'The last stop goes in first, so the first one is at the door.',
    empty: 'This vehicle has no orders on this day.',
    isIn: (n: number, all: number) =>
      n === all ? (n === 1 ? 'It is in' : `All ${n} are in`) : `${n} of ${all} are in`,
    blocked: (n: number) =>
      n === 1
        ? '1 piece of a later stop is in the way'
        : `${n} pieces of later stops are in the way`,
    guess: 'Size guessed from the goods',
    guessHold: 'Usual inside size. Measure this vehicle on the Fleet page.',
    weight: (n: number, max: number) => `${kg(n)} of ${kg(max)} kg`,
    room: (percent: number) => `${percent}% of the room`,
    left: (n: number) => (n === 1 ? '1 piece is on the dock' : `${n} pieces are on the dock`),
    piece: (n: number, id: number) => `Piece ${n} of order ${id}`,
    turn: 'Turn',
    takeOut: 'Take out',
    putIn: 'Put in',
    noRoom: 'There is no room for this piece.',
    moved: (piece: string) => `${piece} moved`,
    out: (piece: string) => `${piece} is on the dock`,
    packed: 'Packed again, last stop first',
    again: 'Pack again',
    rest: 'Pack the rest',
    show: 'Show how to load it',
    stop: 'Stop',
    step: 'Pieces loaded',
    steps: (n: number, all: number) => `${n} of ${all} loaded`,
    front: 'Look from the door',
    keys: 'Arrow keys move the chosen piece, R turns it, Delete takes it out.',
  },

  warehouse: {
    title: 'Warehouse',
    help: 'Drag a package to a shelf, a dock or another warehouse. Double click sends it one step on.',
    hall: 'The warehouse from the inside, in 3D',
    warehouses: 'Warehouses',
    full: (used: number, all: number) => `${used} of ${all} shelves in use`,
    none: 'Your company has no warehouse yet.',
    add: 'Add warehouse',
    edit: 'Change warehouse',
    name: 'Name',
    racks: 'Racks, with 12 shelves each',
    expect: 'Expect a package',
    what: 'What is it?',
    count: 'Pieces',
    forOrder: 'Order number, if it belongs to one',
    day: 'Expected on',
    at: 'Time',
    in: 'Coming in',
    stock: 'In stock',
    out: 'Going out today',
    noIn: 'Nothing is on its way here.',
    noStock: 'No shelf holds this.',
    noOut: 'No order leaves today.',
    find: 'Find in stock',
    pieces: (n: number) => (n === 1 ? '1 piece' : `${kg(n)} pieces`),
    due: (at: number) => `expected ${clock(at)}`,
    late: (at: number) => `late, expected ${clock(at)}`,
    from: (name: string) => `from ${name}`,
    leaves: (at: number, driver: string) => `${clock(at)}, ${driver}`,
    missing: 'No goods here yet',
    number: (id: number) => `Package ${id}`,
    order: (id: number) => `Order ${id}`,
    place: {
      coming: 'On its way',
      back: 'Coming back',
      arrived: 'Incoming dock',
      shelf: 'On a shelf',
      ready: 'Outgoing dock',
      loaded: 'In the vehicle',
      gone: 'Left the building',
    } as Record<Place, string>,
    shelf: (code: string) => `Shelf ${code}`,
    next: {
      arrived: 'Receive',
      shelf: 'Store',
      ready: 'Bring to dock',
      sent: 'Load',
    },
    moveTo: 'Move to',
    choose: 'Choose a place',
    moved: (name: string, place: string) => `${name}: ${place}`,
    pick: 'Take some for an order',
    orderNumber: 'Order number',
    take: 'Take to the dock',
    picked: (n: number, id: number) => `${kg(n)} for order ${id} on the outgoing dock`,
    saved: (name: string) => `${name} saved`,
    history: 'What happened',
    did: (what: ParcelEvent['what'], note: string | null) => {
      const [a = '', b = ''] = note?.split(':') ?? [];
      return {
        coming: 'Not here after all',
        arrived: 'Received at the dock',
        shelf: `Put on shelf ${note}`,
        ready: note ? `Taken from shelf ${note} to the dock` : 'Brought to the outgoing dock',
        sent: 'Loaded',
        added: 'Entered',
        edited: 'Details changed',
        counted: `Counted: ${a} before, ${b} now`,
        picked: `${a} taken for order ${b}`,
        moved_on: `Sent to ${note}`,
        called_back: `Called back to ${note}`,
      }[what];
    },
    and: ', ',
    signs: { in: 'IN', out: 'OUT' },
    reset: 'Whole hall',
  },

  shipments: {
    title: 'My deliveries',
    help: 'Drag the van to one of your addresses to have something delivered there.',
    street: 'Your addresses',
    addAddress: 'Add address',
    editAddress: 'Change address',
    called: 'What do you call it?',
    save: 'Save this address',
    here: 'Deliver here',
    remove: 'Remove',
    removed: (name: string) => `${name} removed`,
    saved: (name: string) => `${name} saved`,
    open: 'Coming to you',
    noOpen: 'Nothing is on its way. Request a delivery when you need one.',
    past: 'Delivered before',
    noPast: 'Finished deliveries appear here.',
    again: 'Order again',
    all: 'All orders',
    news: 'News',
    noNews: 'You hear here when something happens to a delivery.',
    read: 'Mark as read',
    unread: 'New',
    arrives: (n: number) => (n < 2 ? 'At your door any moment' : `At your door in ${n} minutes`),
    onRoad: 'On the way to you',
    planned: (at: number) => `Planned for about ${clock(at)}`,
    waiting: 'We are looking for a driver',
    held: 'On hold',
    window: (day: string, from: number, to: number) => `${day}, ${clock(from)} to ${clock(to)}`,
    map: 'Where the van is now',
    did: {
      assigned: 'A driver has been found',
      planned: 'The time has changed',
      waiting: 'Looking for a driver again',
      moving: 'On the way to you',
      delivered: 'Delivered',
      held: 'On hold',
      cancelled: 'Cancelled',
    } as Record<News['what'], string>,
    to: (town: string) => `Delivery to ${town}`,
  },

  site: {
    // The name of the product stands only here and in the Arabic text below.
    name: 'Dawnhaul',
    track: 'Track a delivery',
    tour: "A delivery's day",
    contact: 'Contact',
    signIn: 'Sign in',
    talk: 'Talk to us',
    openUntil: (time: string) => `Someone answers until ${time}. Press a sign to copy it.`,
    closedUntil: (time: string) => `The gate is closed. Someone answers from ${time}.`,
    way: { phone: 'Phone', email: 'Email', address: 'Address' },
    exampleAddress: '1 Example Street, Al Quoz, Dubai',
    copyIt: 'Copy',
    copiedIt: 'Copied',
    atHour: (time: string) => `The gate at ${time} in Dubai`,
    exampleHelp:
      'Drag the clock to see when the gate is open. These details are made up, because Dawnhaul is a portfolio project and not a real company.',
    code: 'Tracking code',
    find: 'Find it',
    badCode: 'A code has 12 signs, 0 to 9 and A to F, such as 7F3A-92C1-B04E.',
    missing: 'No delivery has this code',
    looking: 'Looking for your delivery',
    where: 'Where is my delivery?',
    whereHelp: 'Type the code from the company that sends it. You do not need an account.',
    from: (company: string) => `From ${company}`,
    held: 'The company knows and is working on it.',
    drive: 'Drive the van back to see an earlier step',
    step: {
      created: 'Ordered',
      assigned: 'Driver found',
      moving: 'On the road',
      delivered: 'Delivered',
    },
    stepHelp: {
      created: 'The company has the order, with its address and time.',
      assigned: 'A driver has it on the list, with a planned time.',
      moving: 'Now you see the van on the map, and the minutes it still needs.',
      delivered: 'Handed over, with a signature or a photo.',
    },
    title: ['From first light', 'to last delivery.'],
    titleHelp:
      'Scroll, or drag the carton along the road below, and follow one delivery through its day.',
    along: 'Time of the day',
    stops: [
      {
        name: 'An order comes in',
        says: 'A customer drags a van onto their address, or the office types it in. It is on the dispatch board at once.',
      },
      {
        name: 'The warehouse gets it ready',
        says: 'The goods are received, get a shelf, and stand at the dock before their van leaves.',
      },
      {
        name: 'A driver gets the route',
        says: 'The dispatcher drops the order on a driver. The stops go in the order with the least driving.',
      },
      {
        name: 'Everyone sees it coming',
        says: 'The office follows the van on the live map. The person who waits sees the minutes that are left.',
      },
      {
        name: 'Handed over, with proof',
        says: 'A signature or a photo at the door closes the order. The office knows before the van turns around.',
      },
    ],
    again: 'Double click to see it again',
    drives: (from: ReactNode, to: ReactNode, time: ReactNode) => [
      'From ',
      from,
      ' to ',
      to,
      ' takes about ',
      time,
      '.',
    ],
    same: 'a few minutes',
    minutes: (n: number) => `${n} minutes`,
    start: 'Start',
    end: 'Destination',
    coverage:
      'Drag the van or the house to another area, or press the name of one. The times are for the usual traffic by day.',
    swap: 'Swap them',
    all: 'All areas',
    ask: 'Something on its way to you?',
  },

  reports: {
    sentence: (onTime: number, all: number) =>
      `${onTime} of ${all} ${all === 1 ? 'delivery' : 'deliveries'} arrived on time`,
    nothing: 'No deliveries here',
    period: (from: string, to: string) => `${from} to ${to}`,
    clear: 'Show everything',
    range: 'How far back',
    last: (days: number) => `${days} days`,
    ends: 'How deliveries ended',
    end: { on_time: 'On time', late: 'Late', missed: 'Not delivered' } as Record<End, string>,
    days: 'Deliveries for each day. Arrow keys move, Shift chooses more days.',
    day: (name: string, c: Counts) =>
      `${name}: ${c.on_time} on time, ${c.late} late, ${c.missed} not delivered`,
    quiet: 'No deliveries',
    reasons: 'Why it was not delivered',
    noReasons: 'Everything here was delivered.',
    open: 'Never finished',
    drivers: 'Drivers',
    areas: 'Areas',
    share: (percent: number) => `${percent}% on time`,
    list: 'Orders behind these numbers',
    worst: (shown: number, all: number) => `The worst ${shown} of ${all}`,
    all: (n: number) => `${n} ${n === 1 ? 'order' : 'orders'}, the worst first`,
    table: 'The days as a table',
    date: 'Day',
  },

  finances: {
    title: (month: string, left: number) =>
      left < 0
        ? `${month} has cost AED ${kg(-left)} more than it earned`
        : `${month} leaves AED ${kg(left)} so far`,
    owed: (n: number) =>
      n
        ? `Customers still owe you AED ${kg(n)}. Carry the gold of a shop to the cash box when it is paid.`
        : 'Every delivery is paid.',
    souk: 'Customers who have not paid',
    shop: (name: string, n: number, orders: number) =>
      `${name} owes AED ${kg(n)} for ${orders === 1 ? '1 delivery' : `${orders} deliveries`}`,
    since: (days: number) => (days === 1 ? 'since yesterday' : `for ${days} days`),
    today: 'since today',
    nothingOwed: 'All paid',
    box: 'Cash box',
    boxHelp: 'Show what was paid last',
    lately: 'Paid last',
    nothingPaid: 'Nothing is paid yet.',
    back: 'Not paid after all',
    allPaid: 'All paid',
    onePaid: 'Paid',
    paid: (name: string, n: number) => `${name} paid AED ${kg(n)}`,
    unpaid: 'Marked as not paid',
    unpriced: 'Set the missing prices first.',
    feeOf: (id: number) => `Price of order ${id} in AED`,
    months: 'The last six months',
    monthsHelp: 'Choose a month to see what it cost.',
    income: 'Deliveries',
    costs: 'Costs',
    left: 'Left',
    month: (name: string, income: number, costs: number) =>
      `${name}: deliveries AED ${kg(income)}, costs AED ${kg(costs)}, left AED ${kg(income - costs)}`,
    spent: (month: string) => `Costs in ${month}`,
    noCosts: 'No cost written down for this month.',
    kind: {
      salaries: 'Salaries',
      fuel: 'Fuel',
      repairs: 'Repairs',
      rent: 'Rent',
      tolls: 'Tolls and parking',
      other: 'Something else',
    } as Record<CostKind, string>,
    addCost: 'Write down a cost',
    what: 'For what',
    amount: 'AED',
    day: 'Day',
    note: 'Remark, if you like',
    add: 'Add cost',
    added: (kind: string, n: number) => `${kind}, AED ${kg(n)}, written down`,
    remove: (kind: string, n: number) => `Remove ${kind}, AED ${kg(n)}`,
    removed: 'Cost removed',
    prices: 'What a delivery costs',
    example: 'These prices are examples. Save your own.',
    sentence: (start: ReactNode, upTo: ReactNode, more: ReactNode): ReactNode => [
      'AED ',
      start,
      ' up to ',
      upTo,
      ' kg, and AED ',
      more,
      ' for each further 10 kg.',
    ],
    start: 'AED for a delivery',
    upTo: 'Kilograms included',
    more: 'AED for each further 10 kg',
    weigh: 'Try a weight',
    weighs: (weight: number, fee: number) => `A delivery of ${kg(weight)} kg costs AED ${kg(fee)}`,
    newOnly:
      'New prices count for new orders. Orders you already have keep theirs. VAT comes on top, on the invoice.',
    savePrices: 'Save prices',
    saved: 'Prices saved',
  },

  invoice: {
    title: (n: number) => `Invoice ${n}`,
    tax: 'Tax Invoice',
    plain: 'Invoice',
    otherLang: 'ar',
    otherTax: 'فاتورة ضريبية',
    otherPlain: 'فاتورة',
    example: 'An example. The company, its address and its tax number are made up.',
    isPaid: 'Every delivery on it is paid.',
    isOpen: 'Not paid yet.',
    toFinances: 'Back to the finances',
    toOrders: 'Back to the orders',
    drag: 'Drag the sheet to the printer',
    print: 'Print or save as PDF',
    from: 'From',
    to: 'To',
    date: 'Date',
    currency: 'Currency',
    trn: (n: string) => `Tax number (TRN) ${n}`,
    what: 'Delivery',
    delivered: 'Delivered',
    count: 'Quantity',
    price: 'Price',
    vat: (rate: number) => `VAT ${rate}%`,
    total: 'Total',
    line: (id: number, town: string) => `Order ${id} to ${town}`,
    net: 'Without VAT',
    toPay: 'Total to pay',
    stamp: 'Paid',
    write: (n: number) =>
      n === 1 ? 'Write an invoice for 1 delivery' : `Write an invoice for ${n} deliveries`,
    noAddress: 'First fill in the address of your company, under Invoices below.',
    theirAddress: 'Address of the customer, if you know it',
    theirTrn: 'Tax number of the customer, if they have one',
    sure: (net: number, vat: number, total: number) =>
      `${vat ? `AED ${fils(net)} and AED ${fils(vat)} VAT make AED ${fils(total)}` : `AED ${fils(total)}, without VAT`}. Look twice: an invoice cannot be changed afterwards.`,
    make: 'Write the invoice',
    all: 'Invoices',
    aed: (n: number) => `AED ${fils(n)}`,
    open: 'Not paid',
    none: 'None yet. Open the shop of a customer above to write the first one.',
    details: 'What stands on them about you',
    address: 'Address',
    ourTrn: 'Your tax number (TRN)',
    withVat: 'With a tax number, every new invoice adds 5% VAT.',
    withoutVat: 'Without a tax number, invoices have no VAT.',
    save: 'Save these details',
  },
  settings: {
    title: 'Settings',
    company: 'Everything here is saved at once, and every plan follows it.',
    own: 'Your own account',
    starts: (area: ReactNode): ReactNode => ['Vehicles start in ', area],
    depot: 'Where vehicles start',
    move: 'Drag the depot to another area. The minutes are the drive from there.',
    minutes: (n: number) => `${n} min`,
    traffic: 'Traffic',
    slower: (percent: number) =>
      percent ? `Driving takes ${percent}% longer than on empty roads` : 'The roads are empty',
    fits: 'Every order of today still fits its plan.',
    tight: (n: number) =>
      n === 1
        ? 'Today 1 order no longer fits its plan'
        : `Today ${n} orders no longer fit their plan`,
    hours: 'Hours of a new driver',
    hoursHelp: 'Drivers who are here already keep their own hours.',
    from: 'From',
    to: 'To',
    name: 'Company name',
    save: 'Save',
    saved: 'Saved',
    subscription: (plan: string) => `Your plan is ${plan}`,
    noSale: 'To change the plan or pay, talk to whoever runs this platform.',
    use: {
      people: 'Staff',
      vehicles: 'Vehicles',
      orders: 'New orders this month',
    } as Record<Limit, string>,
    of: (used: number, most: number | null) =>
      most === null ? `${kg(used)}, no limit` : `${kg(used)} of ${kg(most)}`,
    password: 'Your password',
    byEmail: 'Only a link by email changes it. We send it to:',
    change: 'Send me the link',
    sent: 'The link is on its way and works for one hour. You can ask for another in five minutes.',
  },

  nav: {
    label: 'Main',
    today: 'Today',
    drive: 'My day',
    fleet: 'Fleet',
    routes: 'Routes',
    load: 'Load',
    warehouse: 'Warehouse',
    problems: 'Problems',
    map: 'Live map',
    board: 'Dispatch board',
    orders: 'Orders',
    shipments: 'My deliveries',
    companies: 'Companies',
    people: 'People',
    finances: 'Finances',
    reports: 'Reports',
    settings: 'Settings',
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
    slow: 'Too many attempts. Wait a quarter of an hour and try again.',
    road: 'Day or night',
    day: 'Day',
    night: 'Night',
    roadHelp: 'Press or drag the van to choose a light or dark screen',
    call: (phone: string) => `Call ${phone}`,
    write: (email: string) => `Write to ${email}`,
    sentence: ['From first light', 'to last delivery.'],
  },

  forgot: {
    open: 'Forgot your password?',
    title: 'A new password',
    send: 'Send me a link',
    sent: 'If this account was confirmed by email, a link is on its way. Otherwise ask the admin of your company.',
    noMail: 'This server cannot send emails yet. Ask the admin of your company for help.',
    fresh: 'Choose a new password',
    save: 'Save password',
    changed: 'Your new password is saved. Sign in with it now.',
    old: 'This link was used already or is more than an hour old. Ask for a new one.',
    back: 'Back to sign in',
    confirm: 'Confirm your email',
    confirmHelp:
      'We sent you a link. Open it within an hour to start. Look in the spam folder too.',
    done: 'I opened the link',
    again: 'Send it again',
    sentAgain: 'A new link is on its way.',
    other: 'Use another account',
  },

  register: {
    open: 'Register',
    question: 'Are you a customer or a company?',
    customer: 'Customer',
    customerIs: 'I have things delivered.',
    company: 'Company',
    companyIs: 'We deliver for our customers.',
    back: 'I have an account already',
    customerTitle: 'Register as a customer',
    companyTitle: 'Register your company',
    submit: 'Create account',
    other: 'Back to the question',
    made: 'Your account is ready. Wait a minute, then sign in with it.',
    password: 'Password, at least 12 characters',
    yourName: 'Your name',
    deliverer: 'Company that delivers for you',
    choose: 'Choose',
    none: 'No company takes new customers now',
    theCompany: 'The company',
    you: 'You, its first Company Admin',
    licence: 'Trade licence number',
    licenceHelp: '3 to 30 letters and digits, as on the licence',
    trn: 'Tax number (TRN), if you have one',
    trnHelp: '15 digits',
    depot: 'Area of your depot',
    street: 'Street and building',
    from: 'Drivers start at',
    to: 'Drivers finish at',
    trial: 'You start with 30 days for free. Vehicles and people come after this.',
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
    tracking: 'Tracking code',
    address: 'Address',
    area: 'Area',
    account: 'Customer account that can follow it',
    noAccount: 'None',
    day: 'Delivery day',
    from: 'From',
    to: 'Until',
    minutes: 'Minutes at the door',
    weight: 'Weight in kg',
    size: 'One piece in cm, if you know it',
    sizes: { pieces: 'Pieces', length: 'Length', width: 'Width', height: 'Height' },
    measures: (s: Size) =>
      `${s.pieces === 1 ? '1 piece' : `${s.pieces} pieces`}, ${s.length} × ${s.width} × ${s.height} cm`,
    edit: 'Edit',
    history: 'History',
    planned: (t: number) => `Planned for ${clock(t)}`,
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
    toDrive: 'Open in My day',
    price: 'Price',
    noPrice: 'Not set yet',
    paid: 'paid',
    willCost: (n: number) => `This delivery costs AED ${kg(n)}.`,
    receivedBy: (name: string) => `Received by ${name}`,
    signature: 'Signature',
    photo: 'Photo from the door',
    event: {
      created: 'Order created',
      edited: 'Details changed',
      assigned: 'Assigned',
      planned: 'New time',
      waiting: 'Back to waiting',
      moving: 'On the road',
      delivered: 'Delivered',
      held: 'On hold',
      cancelled: 'Cancelled',
      handed: 'Problem handed over',
    },
  },

  companies: {
    title: 'Companies',
    help: 'Drag a company to another plan. Click it to edit.',
    add: 'Add company',
    empty: 'No company on this plan',
    people: (n: number) => (n === 1 ? '1 person' : `${n} people`),
    ended: (date: string) => `Ended ${date}`,
    closed: 'Closed by you',
    company: 'Company name',
    plan: 'Plan',
    end: 'Paid until',
    until: (date: string) => `Paid until ${date}`,
    open: 'People of this company can sign in',
    adminName: 'Name of its first Company Admin',
    adminEmail: 'Email of that Company Admin',
    aed: (n: number) => `AED ${kg(n)}`,
    income: (n: number) => `Subscriptions bring in AED ${kg(n)} a month.`,
    price: (n: number) => (n ? `AED ${kg(n)} a month` : 'Free'),
    allows: (p: PlanTerms) =>
      LIMITS.some((what) => p[what] !== null)
        ? LIMITS.flatMap((what) =>
            p[what] === null ? [] : [`${kg(p[what])} ${LIMIT[what]}`],
          ).join(', ')
        : 'No limits',
    example: 'Example, click to set your own',
    change: (plan: string) => `Change ${plan}`,
    over: (what: Limit, used: number, most: number) =>
      `${kg(used)} ${LIMIT[what]}, the plan allows ${kg(most)}`,
    priceOf: 'Price in AED a month',
    most: {
      people: 'Most staff, customers not counted',
      vehicles: 'Most vehicles',
      orders: 'Most new orders a month',
    } as Record<Limit, string>,
    noLimit: 'No limit',
    limitHelp:
      'A company that has more already keeps everything, but cannot add more until there is room.',
    payments: 'Payments',
    months: 'Months',
    amount: 'Amount in AED',
    record: 'Record payment',
    received: (company: string, n: number) => `${company} paid AED ${kg(n)}`,
    takenBack: 'Payment taken back',
    noPayments: 'No payment written down yet',
    registered: 'Registered by itself',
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
    fleet: 'Vehicle, hours and days off',
  },
};

export type Text = typeof en;
