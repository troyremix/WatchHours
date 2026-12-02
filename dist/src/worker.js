import {readHealthFile} from "./reader.js";
self.onmessage = async event => {
  try {
    const {file, models} = event.data;
    const report=await readHealthFile(file,models,(percent,label)=>self.postMessage({type:"progress",percent,label}));
    self.postMessage({type:"result",report});
  } catch (error) {
    const msg = error?.message || "";
    self.postMessage({type:"error",message:/[\u3400-\u9fff]/.test(msg)?msg:"文件读取失败。请确认文件完整，或解压后选择健康 XML。"});
  }
};
