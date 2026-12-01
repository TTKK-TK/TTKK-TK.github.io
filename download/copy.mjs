const main=document.querySelector('main');
for(const button of document.querySelectorAll('.copy')){
  if(!navigator.clipboard?.writeText)continue;
  button.hidden=false;
  button.onclick=async()=>{
    try {await navigator.clipboard.writeText(button.dataset.value);document.querySelector('#copyStatus').textContent=main.dataset.copied+' · SHA-256';}
    catch{document.querySelector('#copyStatus').textContent=main.dataset.failed;}
  };
}
