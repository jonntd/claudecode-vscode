/**
 * vendor/ajv —— ajv v8 + ajv-formats 镜像（原 bundle: 36106-38673 外层两份与 60189-65619 CLI 侧一份；
 * draft-07 meta-schema `http://json-schema.org/draft-07/schema#`、fast-uri 运行时）。
 */
import AjvClass from "ajv";
import ajvFormatsModule from "ajv-formats";
export default AjvClass;
export const ajvFormats = ajvFormatsModule;
