// Sample reference data for demo purposes. Prices are indicative, not live mandi rates.
const crops = [
  { id: 'rice', yieldQ: 20, costAcre: 28000, sowMonths: [6, 7], harvestMonths: [10, 11], name: 'Rice (Dhan)', nameHi: 'धान', season: 'kharif', sowing: 'Jun-Jul', harvest: 'Oct-Nov', water: 'High', soil: 'Clay loam', regions: ['Rohtas', 'Bhojpur', 'Buxar', 'Kaimur', 'Darbhanga'], tips: ['Use SRI method to save water and raise yield.', 'Transplant 20-25 day old seedlings.', 'Drain the field 10 days before harvest.'] },
  { id: 'maize', yieldQ: 22, costAcre: 22000, sowMonths: [10, 11], harvestMonths: [3, 4], name: 'Maize (Makka)', nameHi: 'मक्का', season: 'rabi', sowing: 'Oct-Nov', harvest: 'Mar-Apr', water: 'Medium', soil: 'Sandy loam', regions: ['Khagaria', 'Samastipur', 'Begusarai', 'Katihar', 'Purnia'], tips: ['Sow on ridges so extra water drains off.', 'Apply nitrogen in three split doses.', 'Dry cobs to 14 percent moisture before storage.'] },
  { id: 'wheat', yieldQ: 18, costAcre: 20000, sowMonths: [11, 12], harvestMonths: [3, 4], name: 'Wheat (Gehun)', nameHi: 'गेहूं', season: 'rabi', sowing: 'Nov-Dec', harvest: 'Mar-Apr', water: 'Medium', soil: 'Loam', regions: ['Patna', 'Nalanda', 'Gaya', 'Aurangabad', 'Vaishali'], tips: ['Sow by 25 November for best yield.', 'Give first irrigation 21 days after sowing.', 'Choose rust-resistant varieties.'] },
  { id: 'lentil', yieldQ: 6, costAcre: 12000, sowMonths: [10, 11], harvestMonths: [2, 3], name: 'Lentil (Masoor)', nameHi: 'मसूर', season: 'rabi', sowing: 'Oct-Nov', harvest: 'Feb-Mar', water: 'Low', soil: 'Loam', regions: ['Patna', 'Vaishali', 'Muzaffarpur', 'Samastipur'], tips: ['Treat seed with Rhizobium culture.', 'Avoid waterlogging.', 'Rotate with cereals to keep soil healthy.'] },
  { id: 'litchi', longTerm: true, yieldQ: 30, costAcre: 60000, sowMonths: [7, 8], harvestMonths: [5, 6], name: 'Litchi (Shahi)', nameHi: 'लीची', season: 'zaid', sowing: 'Jul-Aug (planting)', harvest: 'May-Jun', water: 'Medium', soil: 'Deep loam', regions: ['Muzaffarpur', 'Vaishali', 'Samastipur', 'Darbhanga'], tips: ['Prune after harvest.', 'Cover fruit bunches to reduce borer damage.', 'Harvest in the morning and pack in shade.'] },
  { id: 'makhana', yieldQ: 3.5, costAcre: 90000, sowMonths: [12, 1], harvestMonths: [8, 9], name: 'Makhana (Fox nut)', nameHi: 'मखाना', season: 'zaid', sowing: 'Dec-Jan (nursery)', harvest: 'Aug-Sep', water: 'Pond', soil: 'Pond clay', regions: ['Darbhanga', 'Madhubani', 'Purnia', 'Katihar', 'Saharsa'], tips: ['Use 1-2 ft deep ponds.', 'Harvest seeds from the pond bed by hand or net.', 'Roast and pop seeds soon after drying.'] },
  { id: 'sugarcane', yieldQ: 300, costAcre: 45000, sowMonths: [2, 3], harvestMonths: [12, 1, 2, 3], name: 'Sugarcane (Ganna)', nameHi: 'गन्ना', season: 'zaid', sowing: 'Feb-Mar', harvest: 'Dec-Mar', water: 'High', soil: 'Loam', regions: ['West Champaran', 'East Champaran', 'Gopalganj', 'Siwan'], tips: ['Use disease-free setts.', 'Trash mulching holds soil moisture.', 'Ratoon crop cuts planting cost.'] },
  { id: 'mustard', yieldQ: 6, costAcre: 12000, sowMonths: [10], harvestMonths: [2, 3], name: 'Mustard (Sarson)', nameHi: 'सरसों', season: 'rabi', sowing: 'Oct', harvest: 'Feb-Mar', water: 'Low', soil: 'Sandy loam', regions: ['Gaya', 'Aurangabad', 'Buxar', 'Rohtas'], tips: ['Thin plants 15 days after sowing.', 'Spray for aphids when seen in Jan-Feb.', 'Harvest when 75 percent pods turn yellow.'] }
];

const prices = [
  { cropId: 'rice', mandi: 'Patna', unit: 'quintal', min: 2100, max: 2450 },
  { cropId: 'rice', mandi: 'Rohtas (Sasaram)', unit: 'quintal', min: 2050, max: 2400 },
  { cropId: 'maize', mandi: 'Khagaria', unit: 'quintal', min: 1900, max: 2250 },
  { cropId: 'maize', mandi: 'Samastipur', unit: 'quintal', min: 1850, max: 2200 },
  { cropId: 'wheat', mandi: 'Patna', unit: 'quintal', min: 2250, max: 2500 },
  { cropId: 'wheat', mandi: 'Gaya', unit: 'quintal', min: 2200, max: 2480 },
  { cropId: 'lentil', mandi: 'Muzaffarpur', unit: 'quintal', min: 5800, max: 6500 },
  { cropId: 'litchi', mandi: 'Muzaffarpur', unit: '10 kg', min: 600, max: 1200 },
  { cropId: 'makhana', mandi: 'Darbhanga', unit: 'kg', min: 600, max: 900 },
  { cropId: 'sugarcane', mandi: 'Bettiah', unit: 'quintal', min: 340, max: 365 },
  { cropId: 'mustard', mandi: 'Buxar', unit: 'quintal', min: 5200, max: 5900 }
];

const schemes = [
  { id: 'pm-kisan', name: 'PM-KISAN', benefit: 'Income support of Rs 6,000 per year in three instalments for landholding farmer families.', who: 'Small and marginal landholding farmer families', how: 'Register on pmkisan.gov.in or at a Common Service Centre with Aadhaar and land records.', tags: ['income', 'central'] },
  { id: 'pmfby', name: 'PM Fasal Bima Yojana', benefit: 'Crop insurance against loss from flood, drought, pests and disease.', who: 'Farmers growing notified crops', how: 'Enrol through your bank, CSC or pmfby.gov.in before the cut-off date for the season.', tags: ['insurance', 'central'] },
  { id: 'kcc', name: 'Kisan Credit Card', benefit: 'Short-term farm credit at a low interest rate.', who: 'Farmers, tenant farmers, sharecroppers', how: 'Apply at any bank branch with land or tenancy papers.', tags: ['credit', 'central'] },
  { id: 'dbt-diesel', name: 'Bihar Diesel Anudan', benefit: 'Diesel subsidy for irrigation in drought-declared areas.', who: 'Registered Bihar farmers', how: 'Apply on the Bihar agriculture department DBT portal when the state opens the scheme.', tags: ['irrigation', 'state'] },
  { id: 'soil-health', name: 'Soil Health Card', benefit: 'Free soil test with a fertiliser plan for your plot.', who: 'All farmers', how: 'Ask your block agriculture office for sampling.', tags: ['soil', 'central'] }
];

module.exports = { crops, prices, schemes };
