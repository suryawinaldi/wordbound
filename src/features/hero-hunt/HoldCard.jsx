import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { gameSound } from "./store.js";

// One lease per table, shared by the voting button and every card.
export function usePrivateCard(scope) {
  const [visible, setVisible] = useState(null);
  const lease = useRef(null);
  function close() {
    if (!lease.current) return;
    clearTimeout(lease.current.timer);
    lease.current = null;
    flushSync(() => setVisible(null));
  }
  useLayoutEffect(() => {
    const events = ["blur", "pagehide", "visibilitychange", "scroll", "wheel", "touchmove",
      "pointerup", "pointercancel", "lostpointercapture", "keyup", "contextmenu", "freeze"];
    for (const event of events) window.addEventListener(event, close, true);
    setVisible(null);
    return () => {
      for (const event of events) window.removeEventListener(event, close, true);
      clearTimeout(lease.current?.timer);
      lease.current = null;
    };
  }, [scope]);
  return function card(player, voting = false) {
    const id = (voting ? "vote-" : "card-") + player.id;
    function open() {
      if (lease.current || document.hidden || !player.image) return;
      lease.current = { timer: setTimeout(close, 4000) };
      setVisible({ id, scope });
      gameSound("card");
    }
    const shown = visible?.scope === scope && visible.id === id;
    return <button type="button" className={"sealed" + (voting ? " vote-peek" : "")}
      aria-label={voting ? "Tahan untuk melihat hero" : "Tahan untuk melihat kartu " + player.name}
      onContextMenu={e => e.preventDefault()} onBlur={close}
      onPointerDown={e => {
        if (e.button !== 0 || !e.isPrimary) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        open();
      }}
      onKeyDown={e => {
        if ([" ", "Enter"].includes(e.key)) {
          e.preventDefault();
          if (!e.repeat) open();
        }
      }}>
      <span aria-hidden="true">✧</span>{voting ? "Tahan untuk melihat hero" : "Tahan"}
      {shown && <img draggable="false" alt="" src={player.image}/>}
    </button>;
  };
}
