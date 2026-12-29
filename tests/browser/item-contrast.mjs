/* global document, Handlebars, fetch, getComputedStyle */
(async () => {
  const render = async name => Handlebars.compile(await (await fetch(
    "/systems/pf1/templates/items/parts/" + name + ".hbs"
  )).text())({editable:true, activeEffects:[{name:"Chakra Growth",canDelete:true}]});
  const effects = await render("active-effects");
  const traits = await render("item-resistances");
  const luminance = rgb => rgb.match(/[\d.]+/g).slice(0,3).reduce((sum,value,i)=>{
    const n = Number(value)/255;
    return sum + [0.2126,0.7152,0.0722][i] * (n <= 0.04045 ? n/12.92 : ((n+0.055)/1.055)**2.4);
  },0);
  const check = (selector, surface, minimum) => {
    const elements = document.querySelectorAll(selector);
    if (!elements.length) throw Error(selector);
    for (const element of elements) {
      const ink = luminance(getComputedStyle(element).color);
      const paper = luminance(getComputedStyle(element.closest(surface)).backgroundColor);
      const contrast = (Math.max(ink,paper)+0.05)/(Math.min(ink,paper)+0.05);
      if (contrast < minimum) throw Error(selector+" contrast "+contrast);
    }
  };
  for(const theme of ["dark","light"]) {
    document.body.className = "vtt theme-"+theme;
    document.body.innerHTML = '<form class="application pf1 sheet item buff themed naruto-zen-target theme-'+theme+'"><div class="window-content"><section class="tab advanced active">'+effects+'</section><section class="tab changes active"><div class="granted-traits">'+traits+'</div></section></div></form>';
    const native = () => getComputedStyle(document.querySelector(".resistance-selector")).color;
    const before = native();
    document.body.classList.add("naruto-zen");
    check(".active-effect-list .list-header h4",".list-header",4.5);
    check(".list-header .controls a",".list-header",3);
    check(".active-effect .controls a, .granted-traits .controls a",".window-content",3);
    document.body.classList.remove("naruto-zen");
    if(native()!==before) throw Error("Theme toggle leaked");
  }
  document.body.replaceChildren();
  return "PF1 item controls and headers passed in both themes";
})();
