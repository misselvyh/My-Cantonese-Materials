// One illustration per built-in lesson, in lesson order. Each scene
// depicts that lesson's actual dialogue (see the comment on its line)
// with human characters acting it out, in the same soft pastel palette
// as the games illustration. Lessons added later by the admin
// (slot >= 41) fall back to the generic study illustration.
import fallbackImg from "./assets/lesson-study.webp";
import lesson00Img from "./assets/lessons/lesson-00.webp"; // introductions, asking family names
import lesson01Img from "./assets/lessons/lesson-01.webp"; // good morning greeting at sunrise
import lesson02Img from "./assets/lessons/lesson-02.webp"; // watching a movie at the cinema
import lesson03Img from "./assets/lessons/lesson-03.webp"; // buying a pen at a stationery shop
import lesson04Img from "./assets/lessons/lesson-04.webp"; // family of five portrait
import lesson05Img from "./assets/lessons/lesson-05.webp"; // buying a new camera
import lesson06Img from "./assets/lessons/lesson-06.webp"; // reading French aloud, Eiffel tower
import lesson07Img from "./assets/lessons/lesson-07.webp"; // new television in the living room
import lesson08Img from "./assets/lessons/lesson-08.webp"; // school building and signpost
import lesson09Img from "./assets/lessons/lesson-09.webp"; // trip to Japan: torii, Mount Fuji
import lesson10Img from "./assets/lessons/lesson-10.webp"; // classroom clock, end of class
import lesson11Img from "./assets/lessons/lesson-11.webp"; // eight months in Europe with a suitcase
import lesson12Img from "./assets/lessons/lesson-12.webp"; // sick in bed with thermometer and soup
import lesson13Img from "./assets/lessons/lesson-13.webp"; // asking directions: crossroads and postbox
import lesson14Img from "./assets/lessons/lesson-14.webp"; // restaurant waiter presenting a fish dish
import lesson15Img from "./assets/lessons/lesson-15.webp"; // phone call, taking a message
import lesson16Img from "./assets/lessons/lesson-16.webp"; // Chinese and French books side by side
import lesson17Img from "./assets/lessons/lesson-17.webp"; // moving into a new apartment, welcome from neighbours
import lesson18Img from "./assets/lessons/lesson-18.webp"; // arranging the living room, hanging a painting
import lesson19Img from "./assets/lessons/lesson-19.webp"; // putting on makeup while friends wait downstairs
import lesson20Img from "./assets/lessons/lesson-20.webp"; // Charlotte introduces herself, maple leaf and Hong Kong
import lesson21Img from "./assets/lessons/lesson-21.webp"; // big family of eight at home
import lesson22Img from "./assets/lessons/lesson-22.webp"; // art exhibition gallery
import lesson23Img from "./assets/lessons/lesson-23.webp"; // birthday gift shopping with a calendar
import lesson24Img from "./assets/lessons/lesson-24.webp"; // cinema entrance and clock, movie time
import lesson25Img from "./assets/lessons/lesson-25.webp"; // smartphone shop in a mall
import lesson26Img from "./assets/lessons/lesson-26.webp"; // visiting a sick friend in hospital with gifts
import lesson27Img from "./assets/lessons/lesson-27.webp"; // phone message during a typhoon
import lesson28Img from "./assets/lessons/lesson-28.webp"; // dim sum lunch with friends
import lesson29Img from "./assets/lessons/lesson-29.webp"; // Chinese New Year: lion dance and red packets
import lesson30Img from "./assets/lessons/lesson-30.webp"; // Mong Kok street with red minibus
import lesson31Img from "./assets/lessons/lesson-31.webp"; // Tsim Sha Tsui clock tower and harbour
import lesson32Img from "./assets/lessons/lesson-32.webp"; // job interview in Central
import lesson33Img from "./assets/lessons/lesson-33.webp"; // amusement park: ferris wheel and roller coaster
import lesson34Img from "./assets/lessons/lesson-34.webp"; // hiking the Peak with the Peak Tram
import lesson35Img from "./assets/lessons/lesson-35.webp"; // concert stage with a singer
import lesson36Img from "./assets/lessons/lesson-36.webp"; // high-speed train day trip to Shenzhen for food
import lesson37Img from "./assets/lessons/lesson-37.webp"; // ferry to Cheung Chau island
import lesson38Img from "./assets/lessons/lesson-38.webp"; // Macau: Ruins of St Paul's and egg tart
import lesson39Img from "./assets/lessons/lesson-39.webp"; // Cantonese opera performer on stage
import lesson40Img from "./assets/lessons/lesson-40.webp"; // wet-market revitalization meeting over plans

import fallbackSoberImg from "./assets/lesson-study-sober.webp";
import lesson00SoberImg from "./assets/lessons-sober/lesson-00.webp";
import lesson01SoberImg from "./assets/lessons-sober/lesson-01.webp";
import lesson02SoberImg from "./assets/lessons-sober/lesson-02.webp";
import lesson03SoberImg from "./assets/lessons-sober/lesson-03.webp";
import lesson04SoberImg from "./assets/lessons-sober/lesson-04.webp";
import lesson05SoberImg from "./assets/lessons-sober/lesson-05.webp";
import lesson06SoberImg from "./assets/lessons-sober/lesson-06.webp";
import lesson07SoberImg from "./assets/lessons-sober/lesson-07.webp";
import lesson08SoberImg from "./assets/lessons-sober/lesson-08.webp";
import lesson09SoberImg from "./assets/lessons-sober/lesson-09.webp";
import lesson10SoberImg from "./assets/lessons-sober/lesson-10.webp";
import lesson11SoberImg from "./assets/lessons-sober/lesson-11.webp";
import lesson12SoberImg from "./assets/lessons-sober/lesson-12.webp";
import lesson13SoberImg from "./assets/lessons-sober/lesson-13.webp";
import lesson14SoberImg from "./assets/lessons-sober/lesson-14.webp";
import lesson15SoberImg from "./assets/lessons-sober/lesson-15.webp";
import lesson16SoberImg from "./assets/lessons-sober/lesson-16.webp";
import lesson17SoberImg from "./assets/lessons-sober/lesson-17.webp";
import lesson18SoberImg from "./assets/lessons-sober/lesson-18.webp";
import lesson19SoberImg from "./assets/lessons-sober/lesson-19.webp";
import lesson20SoberImg from "./assets/lessons-sober/lesson-20.webp";
import lesson21SoberImg from "./assets/lessons-sober/lesson-21.webp";
import lesson22SoberImg from "./assets/lessons-sober/lesson-22.webp";
import lesson23SoberImg from "./assets/lessons-sober/lesson-23.webp";
import lesson24SoberImg from "./assets/lessons-sober/lesson-24.webp";
import lesson25SoberImg from "./assets/lessons-sober/lesson-25.webp";
import lesson26SoberImg from "./assets/lessons-sober/lesson-26.webp";
import lesson27SoberImg from "./assets/lessons-sober/lesson-27.webp";
import lesson28SoberImg from "./assets/lessons-sober/lesson-28.webp";
import lesson29SoberImg from "./assets/lessons-sober/lesson-29.webp";
import lesson30SoberImg from "./assets/lessons-sober/lesson-30.webp";
import lesson31SoberImg from "./assets/lessons-sober/lesson-31.webp";
import lesson32SoberImg from "./assets/lessons-sober/lesson-32.webp";
import lesson33SoberImg from "./assets/lessons-sober/lesson-33.webp";
import lesson34SoberImg from "./assets/lessons-sober/lesson-34.webp";
import lesson35SoberImg from "./assets/lessons-sober/lesson-35.webp";
import lesson36SoberImg from "./assets/lessons-sober/lesson-36.webp";
import lesson37SoberImg from "./assets/lessons-sober/lesson-37.webp";
import lesson38SoberImg from "./assets/lessons-sober/lesson-38.webp";
import lesson39SoberImg from "./assets/lessons-sober/lesson-39.webp";
import lesson40SoberImg from "./assets/lessons-sober/lesson-40.webp";

export const LESSON_IMAGES: string[] = [
  lesson00Img,
  lesson01Img,
  lesson02Img,
  lesson03Img,
  lesson04Img,
  lesson05Img,
  lesson06Img,
  lesson07Img,
  lesson08Img,
  lesson09Img,
  lesson10Img,
  lesson11Img,
  lesson12Img,
  lesson13Img,
  lesson14Img,
  lesson15Img,
  lesson16Img,
  lesson17Img,
  lesson18Img,
  lesson19Img,
  lesson20Img,
  lesson21Img,
  lesson22Img,
  lesson23Img,
  lesson24Img,
  lesson25Img,
  lesson26Img,
  lesson27Img,
  lesson28Img,
  lesson29Img,
  lesson30Img,
  lesson31Img,
  lesson32Img,
  lesson33Img,
  lesson34Img,
  lesson35Img,
  lesson36Img,
  lesson37Img,
  lesson38Img,
  lesson39Img,
  lesson40Img,
];

export const LESSON_IMAGE_FALLBACK = fallbackImg;

/* Sober masculine versions of every lesson illustration: the same
   scenes re-graded as slate / steel-blue duotones (grayscale +
   steel-blue colorize), shown when a masculine theme (light or
   dark) is active so no pastel pink scene remains. */
export const LESSON_IMAGES_SOBER: string[] = [
  lesson00SoberImg,
  lesson01SoberImg,
  lesson02SoberImg,
  lesson03SoberImg,
  lesson04SoberImg,
  lesson05SoberImg,
  lesson06SoberImg,
  lesson07SoberImg,
  lesson08SoberImg,
  lesson09SoberImg,
  lesson10SoberImg,
  lesson11SoberImg,
  lesson12SoberImg,
  lesson13SoberImg,
  lesson14SoberImg,
  lesson15SoberImg,
  lesson16SoberImg,
  lesson17SoberImg,
  lesson18SoberImg,
  lesson19SoberImg,
  lesson20SoberImg,
  lesson21SoberImg,
  lesson22SoberImg,
  lesson23SoberImg,
  lesson24SoberImg,
  lesson25SoberImg,
  lesson26SoberImg,
  lesson27SoberImg,
  lesson28SoberImg,
  lesson29SoberImg,
  lesson30SoberImg,
  lesson31SoberImg,
  lesson32SoberImg,
  lesson33SoberImg,
  lesson34SoberImg,
  lesson35SoberImg,
  lesson36SoberImg,
  lesson37SoberImg,
  lesson38SoberImg,
  lesson39SoberImg,
  lesson40SoberImg,
];

export const LESSON_IMAGE_FALLBACK_SOBER = fallbackSoberImg;
