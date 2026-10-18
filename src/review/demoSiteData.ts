/* Demo ecommerce website displayed inside Review Portal canvas.
   Composed of real interactive components with independent scroll. */

export interface DemoProduct {
  id: string;
  name: string;
  price: string;
  oldPrice?: string;
  badge?: string;
  image: string;
}

export const HERO_IMAGE =
  "https://images.pexels.com/photos/4901935/pexels-photo-4901935.jpeg?auto=compress&cs=tinysrgb&h=650&w=940";

export const PRODUCTS: DemoProduct[] = [
  {
    id: "cloud-runner",
    name: "Sneaker Cloud Runner",
    price: "$89",
    oldPrice: "$105",
    badge: "Best Seller",
    image:
      "https://images.pexels.com/photos/1456733/pexels-photo-1456733.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
  },
  {
    id: "urban-walker",
    name: "Urban Walker",
    price: "$76",
    image:
      "https://images.pexels.com/photos/8551780/pexels-photo-8551780.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
  },
  {
    id: "crimson-street",
    name: "Crimson Street",
    price: "$112",
    badge: "New",
    image:
      "https://images.pexels.com/photos/31688982/pexels-photo-31688982.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
  },
  {
    id: "cloud-white",
    name: "Cloud White Edition",
    price: "$99",
    image:
      "https://images.pexels.com/photos/11324518/pexels-photo-11324518.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
  },
  {
    id: "midnight-classic",
    name: "Midnight Classic",
    price: "$124",
    image:
      "https://images.pexels.com/photos/30707531/pexels-photo-30707531.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
  },
  {
    id: "harvest-red",
    name: "Harvest Red",
    price: "$86",
    badge: "Sale",
    image:
      "https://images.pexels.com/photos/14447345/pexels-photo-14447345.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
  },
];
