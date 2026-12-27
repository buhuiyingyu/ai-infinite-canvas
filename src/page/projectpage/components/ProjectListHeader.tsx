// 为画布项目和会话目录提供相同的列表列标题，不参与数据与操作处理。

// 与列表行的封面、名称、时间及菜单列保持对齐。
export default function ProjectListHeader() {
  return <div className="tc-pm__list-header" aria-hidden="true">
    <span>名称</span><span>最后编辑时间</span><span>操作</span>
  </div>
}
