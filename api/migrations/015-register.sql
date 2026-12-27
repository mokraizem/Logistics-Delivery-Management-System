-- What a company fills in when it registers by itself. A company that a Super Admin added has none of it.
alter table company
  add licence text,
  add trn text, -- the tax number, for companies that charge VAT
  add phone text,
  add address text;
