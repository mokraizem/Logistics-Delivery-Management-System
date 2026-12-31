# Routes

Every address of the app and where it leads. The app runs at `http://localhost:5173`.
A page that your role may not open sends you to your own first page. `/track`, `/tour`, `/contact` and `/register` are open to everyone. The road with the van at the foot of every page switches between light and dark.

## Pages

```
"/"             ->  "Sign in" for every role. Once signed in: the first page of your role
"/register"     ->  "Are you a customer or a company?": the start of a new account, for anyone
"/register/customer" -> "Register as a customer": choose the company that delivers for you
"/register/company" ->  "Register your company": its details and its first Company Admin, 30 days free
"/forgot"       ->  "A new password": asks for a link by email (only when the server can send emails)
"/reset"        ->  "Choose a new password": where that link leads
"/track"        ->  "Track a delivery": for anyone, without an account
"/track/7F3A-92C1-B04E" ->  "One delivery": where it is now (the code is on the page of the order)
"/tour"         ->  "A delivery's day": the story of one delivery, and how long a drive takes
"/contact"      ->  "Talk to us": example phone, email and address, and the hours when someone answers
"/companies"    ->  "Companies": registered companies, their plan, payments and end date
"/people"       ->  "People": employees and their roles
"/finances"     ->  "Finances": who still has to pay, costs, what is left each month, and delivery prices
"/invoices/12"  ->  "Invoice": one invoice with VAT, to print or save as a PDF (Company Admin, and its customer)
"/reports"      ->  "Reports": how many deliveries of past days were on time, late or not delivered
"/settings"     ->  "Settings": a link by email for a new password; for the Company Admin also the depot, traffic, hours and name
"/today"        ->  "Today": what needs someone now, for the Operations Manager
"/board"        ->  "Dispatch board": give orders to drivers and plan their hours
"/routes"       ->  "Routes": the best order of stops for each driver
"/load"         ->  "Load": pack a vehicle in 3D, the last stop first
"/warehouse"    ->  "Warehouse": receive, store, count and send goods, in 3D
"/problems"     ->  "Problems": late, held or unplanned orders, with a suggested fix
"/map"          ->  "Live map": where the vehicles are now
"/fleet"        ->  "Fleet": vehicles, workshop, shifts and days off
"/shipments"    ->  "My deliveries": the customer's addresses, what is coming, news, and past deliveries
"/orders"       ->  "Orders": the list of orders. Customers and drivers see only their own
"/orders/48216" ->  "One order": details, stage and history (any order number)
"/drive"        ->  "My day": the driver's stops of today
"/drive/48216"  ->  "One stop": start, deliver with proof, or report a problem
```

## Who opens what

The first page in each line is where that role lands after signing in. Everyone also has `/settings`, behind their own name.

| Role               | Pages                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Super Admin        | `/companies`, `/reports`                                                                                                 |
| Company Admin      | `/orders`, `/problems`, `/board`, `/routes`, `/warehouse`, `/load`, `/map`, `/fleet`, `/people`, `/finances`, `/reports` |
| Operations Manager | `/today`, `/problems`, `/map`, `/board`, `/routes`, `/warehouse`, `/load`, `/fleet`, `/orders`, `/reports`               |
| Dispatcher         | `/board`, `/routes`, `/load`, `/problems`, `/map`, `/fleet`, `/orders`                                                   |
| Warehouse Manager  | `/warehouse`, `/load`, `/orders`                                                                                         |
| Driver             | `/drive`, `/orders`                                                                                                      |
| Customer           | `/shipments`, `/orders`                                                                                                  |

## API

The pages talk to these. They answer only to someone who is signed in, except sign-in, health and tracking.

```
GET    "/api/health"                  ->  "Is the server running?"
GET    "/api/backup"                  ->  "Copy the online database", only for Vercel, once a day
POST   "/api/auth/sign-in/email"      ->  "Sign in"
POST   "/api/auth/request-password-reset"  ->  "Send me a link for a new password"
POST   "/api/password"                ->  "Send the link to my own mailbox", when signed in
POST   "/api/auth/reset-password"     ->  "Save the new password"
POST   "/api/register/again"          ->  "Send the link that confirms my email again"
POST   "/api/auth/sign-out"           ->  "Sign out"
GET    "/api/track/:code"             ->  "Where a delivery is, without names or addresses"
GET    "/api/me"                      ->  "Who am I, and what is my role?"

GET    "/api/companies"               ->  "List the companies"
GET    "/api/plans"                   ->  "Prices and limits of the subscription plans (Super Admin)"
PATCH  "/api/plans/:id"               ->  "Change the price and limits of a plan (Super Admin)"
GET    "/api/companies/:id/payments"  ->  "What a company paid (Super Admin)"
POST   "/api/companies/:id/payments"  ->  "Write down a payment (Super Admin)"
DELETE "/api/companies/:id/payments/:payment"  ->  "Take back the last payment (Super Admin)"
GET    "/api/subscription"            ->  "Own plan, use and payments (Company Admin)"
POST   "/api/companies"               ->  "Register a company with its first admin"
PATCH  "/api/companies/:id"           ->  "Change a company or its plan"
GET    "/api/people"                  ->  "List the people of my company"
POST   "/api/people"                  ->  "Add a person"
PATCH  "/api/people/:id"              ->  "Change a person or their role"
GET    "/api/team"                    ->  "Drivers and customers to choose from"
GET    "/api/prices"                  ->  "What a delivery costs (whoever can make an order)"
PUT    "/api/prices"                  ->  "Change it (Company Admin)"
GET    "/api/finances"                ->  "Income, costs and unpaid deliveries (Company Admin)"
POST   "/api/finances/paid"           ->  "Mark deliveries as paid, or not paid after all"
PUT    "/api/finances/fee/:id"        ->  "Give one unpaid order another price"
POST   "/api/finances/costs"          ->  "Write down a cost"
DELETE "/api/finances/costs/:id"      ->  "Remove a cost"
POST   "/api/invoices"                ->  "Write an invoice for delivered orders (Company Admin)"
GET    "/api/invoices/:id"            ->  "One invoice (Company Admin, and its customer)"

GET    "/api/orders"                  ->  "List, search and sort orders"
POST   "/api/orders"                  ->  "Create an order"
GET    "/api/orders/:id"              ->  "One order with its history"
PUT    "/api/orders/:id"              ->  "Edit an order"
POST   "/api/orders/:id/stage"        ->  "Assign, start, deliver, hold or cancel"
POST   "/api/orders/:id/handler"      ->  "Give a problem to a colleague"
GET    "/api/orders/:id/photo/:event" ->  "The photo taken at the door"

GET    "/api/shipments"               ->  "A customer's addresses, deliveries and news"
POST   "/api/shipments/seen"          ->  "Mark the news as read"
POST   "/api/addresses"               ->  "Save an address"
PUT    "/api/addresses/:id"           ->  "Change an address"
DELETE "/api/addresses/:id"           ->  "Remove an address"

GET    "/api/board"                   ->  "Everything planned for one day"
POST   "/api/board/plan"              ->  "Save changes to the plan"
GET    "/api/fleet"                   ->  "Vehicles, shifts and days off"
POST   "/api/vehicles"                ->  "Add a vehicle"
PATCH  "/api/vehicles/:id"            ->  "Change a vehicle"
POST   "/api/vehicles/:id/move"       ->  "Give a vehicle to a driver, the yard or the workshop"
PATCH  "/api/drivers/:id/shift"       ->  "Change working hours"
POST   "/api/drivers/:id/off"         ->  "Give or take back a day off"

GET    "/api/loads"                   ->  "What goes into each vehicle on one day"
PUT    "/api/loads/:driver"           ->  "Save where the pieces stand"

GET    "/api/stock"                   ->  "Warehouses, packages, and the orders they belong to"
POST   "/api/warehouses"              ->  "Add a warehouse"
PATCH  "/api/warehouses/:id"          ->  "Change a warehouse"
POST   "/api/parcels"                 ->  "Expect a package"
PATCH  "/api/parcels/:id"             ->  "Correct the count, name or time of a package"
POST   "/api/parcels/:id/move"        ->  "To a dock, a shelf, a vehicle or another warehouse"
POST   "/api/parcels/:id/pick"        ->  "Take some of the stock for an order"
GET    "/api/parcels/:id/events"      ->  "What happened to a package"

GET    "/api/my-day"                  ->  "The driver's stops of today"
GET    "/api/positions"               ->  "Where the vehicles are"
POST   "/api/positions"               ->  "The driver's phone sends its location"

GET    "/api/reports"                 ->  "How the deliveries of past days ended"

PATCH  "/api/settings"                ->  "Change the depot, traffic, hours or name of my company"
```
