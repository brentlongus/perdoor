// Every tool on the site, with its page address and the copy for its FAQ entry (/faq).
export const XRAYS = [
  {
    id: 'om', type: 'om', path: '/om-xray', name: 'OM X-Ray', main: 'OM', doc: 'OM', docLong: 'offering memorandum',
    blurb: 'Upload an offering memorandum and get a one-page executive summary of the deal: the story, highlights, property and market, plus price per door, cap rate on actuals, pro forma vs. T12 and the questions to ask.',
    tip: 'Works best when the OM includes a rent roll summary, a T12 and the broker’s pro forma.',
    formula: 'Cap rate on actuals = T12 NOI ÷ asking price\nGap = broker pro forma ÷ actual − 1\nValue at broker’s cap = T12 NOI ÷ broker cap rate',
    explain: 'AI reads the whole OM and condenses it into an executive summary (the offering, highlights, property, location and business plan), then pulls the price, unit mix, T12 and the broker’s pro forma, and we compare them and flag the biggest gaps. Always confirm the numbers against the source documents.',
    who: 'Buyers, lenders and investment committees use it to get through long offering memorandums fast, brief a meeting on one page and walk into the first call with the right questions.',
    rows: ['Executive summary for meetings', 'Price per door, broker vs. actual cap', 'Pro forma vs. actuals, line by line', 'Closer Look flags and the questions to ask'],
    steps: ['Reading the pages…', 'Finding price, units and address…', 'Pulling the broker pro forma…', 'Finding the actual T12 numbers…', 'Comparing pro forma to actuals…', 'Checking for red flags…', 'Writing the executive summary…'],
  },
  {
    id: 'rrm', type: 'rent_roll', path: '/rent-roll-xray', name: 'Rent Roll X-Ray', main: 'Rent Roll', doc: 'rent roll', docLong: 'rent roll',
    blurb: 'Upload a rent roll and get occupancy, unit mix, rents, loss to lease and lease expirations, ready to download.',
    tip: 'Yardi, RealPage, AppFolio, Entrata and most other exports work, as PDF, Excel or CSV.',
    formula: 'Occupancy = occupied units ÷ total units\nLoss to lease = (market rent − in-place rent) ÷ market rent, on occupied units\nAverages are weighted by unit count',
    explain: 'AI reads the units, floor plans, rents, lease dates and balances from your file, then we calculate the summary. Always spot-check a few units against the original before relying on it.',
    who: 'Buyers, brokers and lenders use it to get through a new rent roll in seconds instead of rekeying it into a spreadsheet.',
    rows: ['Occupancy and unit mix', 'In-place vs. market rent, per unit and per SF', 'Loss to lease by floor plan', 'Lease expirations and balances owed'],
    steps: ['Reading the rows…', 'Finding units and floor plans…', 'Pulling in-place and market rents…', 'Checking occupancy and vacancies…', 'Lining up lease dates…', 'Measuring loss to lease…', 'Building your summary…'],
  },
  {
    id: 'tm', type: 't12', path: '/t12-xray', name: 'T12 X-Ray', main: 'T12', doc: 'T12', docLong: 'trailing-12 operating statement',
    blurb: 'Upload a trailing-12 operating statement and get NOI, per-door income and expenses, a monthly trend and what stands out, ready to download.',
    tip: 'Monthly operating statements from most property-management systems work, as PDF, Excel or CSV.',
    formula: 'EGI = gross potential rent − vacancy − concessions − bad debt + other income\nNOI = EGI − operating expenses\nExpense ratio = operating expenses ÷ EGI',
    explain: 'AI reads the income and expense lines and the 12 monthly columns from your file, then we calculate the summary and flag anything unusual. Always spot-check the totals against the original before relying on them.',
    who: 'Buyers, lenders and asset managers use it to get through a seller’s T12 in seconds and spot what needs a question.',
    rows: ['NOI, income and expenses, per door', 'T12, T3 and T1 annualized side by side', 'Loan sizing at today’s 10-year rate', 'Closer Look flags: one-time spikes and concessions'],
    steps: ['Reading the statement…', 'Finding income lines…', 'Finding expense lines…', 'Lining up the 12 months…', 'Checking for one-time spikes…', 'Working out T3 and T1…', 'Building your summary…'],
  },
  {
    id: 'loc', type: 'location', path: '/location-xray', name: 'Location X-Ray', main: 'Location', doc: 'address', docLong: 'property address', input: 'address',
    blurb: 'Enter a street address and ZIP code and get a location snapshot: people, incomes, renters and home values nearby and within a 30-minute drive, plus major employers and the nearest retailers, grocery, hospitals and colleges.',
    tip: '',
    formula: 'Each ring adds up the Census block groups whose center falls inside it\nAverage income = total household income ÷ households\nMedians are averages of block-group medians, weighted by households',
    explain: 'We place the address with the Census Bureau’s geocoder, then add up the latest American Community Survey 5-year estimates for the block groups within 1, 3 and 5 miles and within a 10, 15 and 30 minute drive. Jobs come from the Census Bureau’s LEHD data, the ZIP home market from Realtor.com, and nearby retailers, grocery, hospitals and colleges from OpenStreetMap. Figures are estimates for comparing locations, not exact counts.',
    who: 'Buyers, brokers and lenders use it to size up a submarket before a tour, check an OM’s demographics against the source, and see what’s nearby.',
    rows: ['Aerials and a map of what’s nearby', 'People, incomes, renters and jobs nearby and within a 30-minute drive', 'Rents, home values and the ZIP home market', 'Major employers, retailers, grocery and hospitals'],
    steps: ['Finding the address…', 'Mapping the 1, 3 and 5 mile rings…', 'Pulling Census figures for each ring…', 'Adding up people, incomes and renters…', 'Finding nearby retailers and anchors…', 'Building your snapshot…'],
  },
];


export const byType = (type) => XRAYS.find((x) => x.type === type);
export const byPath = (path) => XRAYS.find((x) => x.path === path);
