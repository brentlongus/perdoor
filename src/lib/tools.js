// Every tool on the site, with its page address and the copy for its "How it works" section.
export const XRAYS = [
  {
    id: 'om', type: 'om', path: '/om-xray', name: 'OM X-Ray', main: 'OM', doc: 'OM', docLong: 'offering memorandum',
    blurb: 'Upload an offering memorandum and get the deal snapshot: price per door, cap rate on actuals, pro forma vs. T12 and the questions to ask.',
    tip: 'Works best when the OM includes a rent roll summary, a T12 and the broker’s pro forma.',
    formula: 'Cap rate on actuals = T12 NOI ÷ asking price\nGap = broker pro forma ÷ actual − 1\nValue at broker’s cap = T12 NOI ÷ broker cap rate',
    explain: 'AI reads the price, unit mix, rent roll summary, T12 and the broker’s pro forma from the OM, then we compare them and flag the biggest gaps. Always confirm the numbers against the source documents.',
    who: 'Buyers and their lenders use it to triage offering memorandums fast and walk into the first call with the right questions.',
    rows: ['Price per door and per SF', 'Broker cap rate vs. cap rate on actual T12 NOI', 'Pro forma vs. actuals, line by line', 'Implied value at the broker’s cap', 'Red flags and the questions to ask', 'Download as PDF or Excel', 'And more'],
    steps: ['Finding price, units and the rent roll…', 'Comparing the pro forma to the T12…', 'Writing your deal snapshot…'],
  },
  {
    id: 'rrm', type: 'rent_roll', path: '/rent-roll-xray', name: 'Rent Roll X-Ray', main: 'Rent Roll', doc: 'rent roll', docLong: 'rent roll',
    blurb: 'Upload a rent roll and get occupancy, unit mix, rents, loss to lease and lease expirations, ready to download.',
    tip: 'Yardi, RealPage, AppFolio, Entrata and most other exports work, as PDF, Excel or CSV.',
    formula: 'Occupancy = occupied units ÷ total units\nLoss to lease = (market rent − in-place rent) ÷ market rent, on occupied units\nAverages are weighted by unit count',
    explain: 'AI reads the units, floor plans, rents, lease dates and balances from your file, then we calculate the summary. Always spot-check a few units against the original before relying on it.',
    who: 'Buyers, brokers and lenders use it to get through a new rent roll in seconds instead of rekeying it into a spreadsheet.',
    rows: ['Physical occupancy and vacant units', 'Unit mix with average size by floor plan', 'In-place vs. market rent, per unit and per SF', 'Loss to lease by floor plan', 'Lease expirations, month by month', 'Balances owed and delinquent units', 'Download as PDF or Excel', 'And more'],
    steps: ['Finding units, rents and lease dates…', 'Matching floor plans…', 'Building your summary…'],
  },
  {
    id: 'tm', type: 't12', path: '/t12-xray', name: 'T12 X-Ray', main: 'T12', doc: 'T12', docLong: 'trailing-12 operating statement',
    blurb: 'Upload a trailing-12 operating statement and get NOI, per-door income and expenses, a monthly trend and what stands out, ready to download.',
    tip: 'Monthly operating statements from most property-management systems work, as PDF, Excel or CSV.',
    formula: 'EGI = gross potential rent − vacancy − concessions − bad debt + other income\nNOI = EGI − operating expenses\nExpense ratio = operating expenses ÷ EGI',
    explain: 'AI reads the income and expense lines and the 12 monthly columns from your file, then we calculate the summary and flag anything unusual. Always spot-check the totals against the original before relying on them.',
    who: 'Buyers, lenders and asset managers use it to get through a seller’s T12 in seconds and spot what needs a question.',
    rows: ['NOI, income and expenses, total and per door', 'Expense ratio and NOI margin', 'Every line item as a % of EGI', 'Monthly NOI trend', 'T3 annualized vs. T12', 'Red flags: one-time spikes, vacancy and concessions', 'Download as PDF or Excel', 'And more'],
    steps: ['Finding income and expense lines…', 'Lining up the 12 months…', 'Building your summary…'],
  },
];


export const byType = (type) => XRAYS.find((x) => x.type === type);
export const byPath = (path) => XRAYS.find((x) => x.path === path);
