// Room labels and furniture labels are persisted semantic data, not graphics.
export const FURNITURE_BY_ROOM={
 'Dining room':['table','chairs','counter'],'Kitchen':['counter','stove','fridge'],'Restroom':['toilet','sink'],'Storage':['shelves','boxes'],'Bar':['bar counter','stools','tables'],'Dance floor':['dance area','DJ booth'],'Stage':['stage','speakers'],'Terrace':['tables','planters'],'Reception':['desk','chairs'],'Hotel room':['bed','wardrobe','desk'],'Lounge':['sofa','coffee table','armchair'],'Screening room':['screen','seating'],'Lobby':['sofa','desk'],'Gym floor':['treadmill','weights','bench'],'Changing room':['lockers','bench'],'Pool hall':['pool','loungers'],'Exhibition':['display cases','bench'],'Reading room':['bookshelves','tables'],'Sports hall':['court','bench'],'Office':['desks','chairs','cabinet'],'Meeting room':['table','chairs'],'Break room':['sofa','table'],'Production hall':['machines','workbench'],'Loading bay':['pallets','shelves'],'Sales floor':['display racks','counter'],'Fitting room':['mirror','bench'],'Checkout':['checkout counter','queue area'],'Grocery floor':['shelves','fridges'],'Consultation':['desk','exam couch'],'Waiting room':['chairs','desk'],'Salon floor':['mirror','salon chair','counter'],'Workshop':['workbench','tools'],'Classroom':['desks','board'],'Staff room':['table','chairs'],'Living room':['sofa','coffee table','TV stand'],'Bedroom':['bed','wardrobe','nightstand'],'Bathroom':['bathtub','toilet','sink'],'Study':['desk','chair','bookshelf'],'Garden':['trees','bench','flowerbed'],'Path':['path','bench'],'Play area':['playground','bench'],'Picnic area':['picnic table','trees'],'Sand':['umbrellas','loungers'],'Water':['swim zone'],'Promenade':['bench','palms'],'Lifeguard':['lifeguard hut'],'Entrance':['door mat','coat rack']
};

// Each pattern is matched against likes and dislikes by the engine.
export const PREFERENCE_FURNITURE=[
 {pattern:/music|rock|metal|guitar|música/,label:'record shelf'},
 {pattern:/art|paint|draw|photograph/,label:'art supplies'},
 {pattern:/sport|fitness|exercise|yoga/,label:'exercise mat'},
 {pattern:/read|book|literature/,label:'bookshelf'},
 {pattern:/plant|garden|nature/,label:'plants'},
 {pattern:/game|gaming|computer/,label:'gaming desk'},
 {pattern:/cook|food|baking/,label:'cookbook shelf'},
];
