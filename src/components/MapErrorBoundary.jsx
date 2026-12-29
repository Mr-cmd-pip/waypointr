import { Component } from 'react';
import PropTypes from 'prop-types';

/** Contain render-time and constructor failures to the map surface. */
export default class MapErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    this.props.onFailure?.(error);
  }

  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

MapErrorBoundary.propTypes = {
  children: PropTypes.node,
  fallback: PropTypes.node.isRequired,
  onFailure: PropTypes.func,
};
