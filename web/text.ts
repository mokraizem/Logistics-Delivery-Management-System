import type { ReactNode } from 'react';
import type { Plan, Problem, Role } from '../shared/api.ts';
import type { Size } from '../shared/load.ts';
import { REASONS, type Reason, type Stage } from '../shared/orders.ts';
import { PLACES } from '../shared/places.ts';
import type { News } from '../shared/shipments.ts';
import type { ParcelEvent, Place } from '../shared/warehouse.ts';
import { clock, type Issue, type Need } from './board/plan.ts';

/** A driver picks a reason from a list; it is saved in English words of our own, with their remark after it. */
const inWords = (reasons: Record<Reason, string>) => (hold: string) => {
  const reason = REASONS.find((r) => hold === r || hold.startsWith(`${r}. `));
  return reason ? reasons[reason] + hold.slice(reason.length) : hold;
};

export const kg = (n: number) => n.toLocaleString('en-GB');

const hours = (n: number) =>
  n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`;

const en = {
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
    closed: 'This account is closed. Ask your administrator to open it again.',
    forbidden: 'Your role does not allow this.',
    invalid: 'Some details are missing or not valid. Check the form and try again.',
    not_found: 'This no longer exists. Reload the page to see the current list.',
    email_taken: 'Another account already uses this email.',
    yourself: 'You cannot change your own role or close your own account.',
    changed: 'Someone else changed this just now. Look at it again before you go on.',
    taken: 'Something already stands on that shelf.',
    no_driver: 'No driver takes this out yet. It needs an order that has a driver.',
    no_time: 'This does not fit into the driver’s day. The dispatch board shows why.',
    busy: 'This driver still has orders. Give those to someone else first.',
    too_heavy: 'The orders of this driver are too heavy for that vehicle.',
    outside: 'This driver has orders outside those hours. Move them on the board first.',
    no_proof: 'Add a photo, or a signature with a name.',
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
          return `Left over from ${n.day}`;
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
    name: 'Logistics',
    track: 'Track a delivery',
    tour: "A delivery's day",
    signIn: 'Sign in',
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
    sentence: ['From first light', 'to last delivery.'],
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
    fleet: 'Vehicle, hours and days off',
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
const hoursAr = (n: number) =>
  n < 60 ? minutes(n) : `${Math.floor(n / 60)} س${n % 60 ? ` ${n % 60} د` : ''}`;

const ar: Text = {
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
          return `متبقٍ من ${n.day}`;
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
    fleet: 'المركبة وساعات العمل والإجازات',
  },
};

export const text = { en, ar };
export type Lang = keyof typeof text;
