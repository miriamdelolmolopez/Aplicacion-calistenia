// Emojis del chat, por categorías. Cada lista va separada por espacios.
const lista = (t: string) => t.split(/\s+/).filter(Boolean);

export const CATEGORIAS_EMOJI: { nombre: string; icono: string; emojis: string[] }[] = [
  {
    nombre: "Caras",
    icono: "😀",
    emojis: lista(
      "😀 😃 😄 😁 😆 😅 😂 🤣 🥲 ☺️ 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥸 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🫣 🤭 🫢 🫡 🤫 🫠 🤥 😶 🫥 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 😈 👿 👹 👺 🤡 💩 👻 💀 ☠️ 👽 🤖 🎃 😺 😸 😹 😻 😼 😽 🙀 😿 😾",
    ),
  },
  {
    nombre: "Gestos",
    icono: "👍",
    emojis: lista(
      "👋 🤚 🖐️ ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 🫶 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 🦾 🦵 🦶 👂 👃 🧠 🫀 🫁 🦷 👀 👁️ 👅 👄 🙈 🙉 🙊 🙋 🙆 🙅 🤷 🤦 💁 🙇",
    ),
  },
  {
    nombre: "Corazones y símbolos",
    icono: "❤️",
    emojis: lista(
      "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❤️‍🔥 💕 💞 💓 💗 💖 💘 💝 💯 💢 💥 💫 💦 💨 💬 💭 💤 ✨ ⭐ 🌟 ⚡ 🔥 🌈 ✅ ❌ ❓ ❗ ➕ ➖ ⚠️ 🚫 ♻️ 🔔 🔝 🆗 🆕 🆒 ➡️ ⬅️ ⬆️ ⬇️ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪",
    ),
  },
  {
    nombre: "Deporte",
    icono: "🏋️",
    emojis: lista(
      "🏋️ 🏃 🚶 🧘 🚴 🏊 🤸 🤾 🧗 🏄 ⛹️ 🤼 🥊 🥋 🎽 🏅 🥇 🥈 🥉 🏆 ⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🏓 🏸 🏒 ⛳ 🏹 🎯 ⛷️ 🏂 🛹 🚵 🏇 🎿 🪂 ⏱️ ⏰ 📈 📉 🩺 💊 🩹 🧴 🛌 🛁 👟",
    ),
  },
  {
    nombre: "Comida",
    icono: "🥗",
    emojis: lista(
      "🍎 🍏 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🍆 🥔 🥕 🌽 🌶️ 🥒 🥬 🥦 🧄 🧅 🍄 🥜 🌰 🍞 🥐 🥖 🥨 🥞 🧇 🧀 🍖 🍗 🥩 🥓 🍔 🍟 🍕 🌭 🥪 🌮 🌯 🥙 🧆 🥚 🍳 🥘 🍲 🥣 🥗 🍿 🍱 🍣 🍤 🍚 🍝 🍜 🍦 🍩 🍪 🎂 🍰 🧁 🍫 🍬 🍭 🍯 🥛 ☕ 🍵 🧃 🥤 🍺 🍻 🥂 🍷 🍸 🍹 💧",
    ),
  },
  {
    nombre: "Naturaleza",
    icono: "🌿",
    emojis: lista(
      "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦆 🦉 🦋 🐝 🐞 🐢 🐍 🐙 🐬 🐳 🦈 🐘 🦒 🐎 🦄 🐕 🐈 🌸 🌼 🌻 🌹 🌷 🌱 🌿 🍀 🌳 🌴 🌵 🍁 ☀️ 🌙 ☁️ 🌧️ ⛈️ ❄️ 🌊 🌍",
    ),
  },
  {
    nombre: "Objetos y fiesta",
    icono: "🎉",
    emojis: lista(
      "🎉 🎊 🎈 🎁 🎶 🎵 🎤 🎧 📱 💻 ⌚ 📷 🎥 📞 📧 📅 📌 📎 📝 📖 💡 🔑 🔒 💰 💳 🛒 🏠 🚗 ✈️ 🚀 🌎 ⏳ 🧼 👕 👖 🎒 🕶️ 👑 💎 🔮 🧿 🪄",
    ),
  },
];
