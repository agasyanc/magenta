# The nearest explicit rule wins. A restricted resource cuts off inheritance.
# A limited membership only exists to hold direct project or document grants.
class TeamAccess
  attr_reader :membership

  def initialize(membership)
    @membership = membership
    @projects = {}
    @files = {}
    membership.access_rules.pluck(:project_id, :server_file_id, :role).each do |project, file, role|
      project ? @projects[project] = role : @files[file] = role
    end
    @project_roles = membership.workspace.projects.pluck(:id, :restricted).to_h do |id, restricted|
      [ id, resolve(@projects[id], restricted, base) ]
    end
  end

  def base
    membership.limited? ? "none" : membership.role
  end

  def project(id)
    id ? @project_roles.fetch(id, "none") : base
  end

  def file(record)
    resolve(@files[record.id], record.restricted?, project(record.project_id))
  end

  def editable?(role)
    %w[owner admin editor].include?(role)
  end

  def manage?(role)
    %w[owner admin].include?(role)
  end

  # Only owners can move files across different inheritance boundaries.
  def standard_project?(id)
    return true if id.nil?

    @standard_ids ||= membership.workspace.projects.where(restricted: false)
      .where.not(id: AccessRule.where.not(project_id: nil).select(:project_id)).ids.to_set
    @standard_ids.include?(id)
  end

  def movable?(record)
    base == "owner" || (editable?(base) && editable?(file(record)) && standard_project?(record.project_id))
  end

  def visible_projects
    @project_roles.reject { |_, role| role == "none" }.keys
  end

  def visible_files(scope)
    return scope if base == "owner"

    inherited = scope.where(restricted: false, project_id: visible_projects + (base == "none" ? [] : [ nil ]))
    denied, granted = @files.keys.partition { |id| @files[id] == "none" }
    inherited.where.not(id: denied).or(scope.where(id: granted))
  end

  private
    def resolve(rule, restricted, inherited)
      return "owner" if base == "owner"

      rule || (restricted ? "none" : inherited)
    end
end
