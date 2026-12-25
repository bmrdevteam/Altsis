/** 시험(Jest는 CommonJS로 바꿔 돌린다)에서만 import.meta.url을 그 파일의 주소로 바꾼다. 운영 코드는 그대로 ESM이다. */
module.exports = ({ template }) => ({
  visitor: {
    MetaProperty(path) {
      if (path.node.meta.name !== "import" || !path.parentPath.isMemberExpression() || path.parent.property.name !== "url") return;
      path.parentPath.replaceWith(template.expression.ast('require("node:url").pathToFileURL(__filename).href'));
    },
  },
});
