// Verified against Climendo's public Norwegian place page and hourly navigation.
const kongsberg='https://www.climendo.com/nb/kongsberg';
const directory='https://www.climendo.com/no-nb';

export function climendoLinks(place:string){
 return place==='kongsberg'
  ? {overview:kongsberg,hourly:`${kongsberg}/time-for-time`}
  : {overview:directory,hourly:null};
}
