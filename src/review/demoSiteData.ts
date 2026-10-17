/* Website ecommerce demo hiển thị trong canvas Review Portal.
   Toàn bộ là component thật, có vùng cuộn riêng — không phải ảnh chụp. */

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
    price: "890.000đ",
    oldPrice: "1.050.000đ",
    badge: "Bán chạy",
    image:
      "https://images.pexels.com/photos/1456733/pexels-photo-1456733.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
  },
  {
    id: "urban-walker",
    name: "Urban Walker",
    price: "760.000đ",
    image:
      "https://images.pexels.com/photos/8551780/pexels-photo-8551780.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
  },
  {
    id: "crimson-street",
    name: "Crimson Street",
    price: "1.120.000đ",
    badge: "Mới",
    image:
      "https://images.pexels.com/photos/31688982/pexels-photo-31688982.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
  },
  {
    id: "cloud-white",
    name: "Cloud White Edition",
    price: "990.000đ",
    image:
      "https://images.pexels.com/photos/11324518/pexels-photo-11324518.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
  },
  {
    id: "midnight-classic",
    name: "Midnight Classic",
    price: "1.240.000đ",
    image:
      "https://images.pexels.com/photos/30707531/pexels-photo-30707531.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
  },
  {
    id: "harvest-red",
    name: "Harvest Red",
    price: "860.000đ",
    badge: "Ưu đãi",
    image:
      "https://images.pexels.com/photos/14447345/pexels-photo-14447345.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
  },
];
