// Catalogue order is intentional: it determines seeded venue placement.
export const CATALOG = [
 ['restaurant','Restaurant',12,'dining'],['cafe','Café',8,'dining'],['bar','Bar',8,'dining'],['metal_bar','Heavy metal bar',3,'nightlife'],['nightclub','Nightclub',3,'nightlife'],
 ['park','Park',5,'outdoor'],['pool','Swimming pool',2,'sport'],['beach','Beach',1,'outdoor'],['hotel','Hotel',4,'hospitality'],['cinema','Cinema',2,'leisure'],['gym','Gym',3,'sport'],['museum','Museum / gallery',3,'leisure'],['library','Library',2,'leisure'],['sports_center','Sports centre',2,'sport'],
 ['office','Office',8,'work'],['factory','Factory',4,'work'],['clothing_shop','Clothing shop',6,'shopping'],['supermarket','Supermarket',5,'shopping'],['clinic','Clinic',3,'services'],['salon','Hair salon',3,'services'],['workshop','Workshop',3,'work'],['school','School',4,'services'],['shop','Shop',6,'shopping']
].map(([id,label,count,group])=>({id,label,count,group}));
export const GROUP_COLORS={dining:'#c97b48',nightlife:'#9879ba',outdoor:'#559a62',sport:'#438eb3',hospitality:'#b78a54',leisure:'#ba7194',work:'#687e9c',shopping:'#c4a348',services:'#7c9a9d',home:'#d492b7'};

// Default rules and exceptions for types/groups. Arrays are copied into each place.
export const DEFAULT_VENUE_RULES={roles:['work','leisure'],hours:['08:00','22:00'],placement:'shuffled'};
export const GROUP_RULES={
 outdoor:{roles:['leisure'],hours:['00:00','24:00']},
 work:{roles:['work']},
 services:{roles:['work']},
 nightlife:{hours:['20:00','04:00']}
};
export const TYPE_RULES={
 beach:{placement:'coast'},
 factory:{placement:'eastmost'},
 hotel:{hours:['00:00','24:00']}
};
