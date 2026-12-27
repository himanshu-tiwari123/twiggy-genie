import Image from "next/image";

const photos: Record<string,string[]> = {
  Biryani:["biryani","hyderabadi-biryani","kolkata-biryani"],
  "North Indian":["dal-makhani","chana-masala"],
  "South Indian":["masala-dosa","idli","dosa"],
  "Street Food":["pani-puri","pav-bhaji"],
  Chinese:["chow-mein","manchurian","chilli-chicken"],
  Healthy:["greek-salad","khichdi"],
  Seafood:["fish-curry","shrimp-and-prawn-as-food"],
  Desserts:["gulab-jamun","rasmalai"],
};

export function FoodPhoto({cuisine,id,dish}: {cuisine?:string; id?:string|null; dish?:string}) {
  const options = photos[cuisine ?? ""] ?? [];
  const number = Number(id?.slice(1)) || 0;
  const key = dish?.toLowerCase().replace(/ \(.*/, "").replaceAll(" ","-");
  const photo = key ? options.find(p=>p===key || key.endsWith("-"+p)) :
    options[(number + Math.floor(number/6)) % options.length];
  return <span className={"food-photo" + (!photo ? " illustrated" : "")}>
    <Image fill unoptimized src={photo ? "/food/"+photo+".webp" : "/feast.svg"} alt=""/>
  </span>;
}
